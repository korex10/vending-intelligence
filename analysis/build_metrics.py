"""Build every metric shown in docs/index.html from the CSVs in data/.
Run: python analysis/build_metrics.py  -> writes analysis/data.json
"""
import pandas as pd, json, sys
import os
D=os.path.join(os.path.dirname(__file__),"..","data")+os.sep
m=pd.read_csv(D+'machines.csv'); p=pd.read_csv(D+'products.csv'); pl=pd.read_csv(D+'platforms.csv')
s=pd.read_csv(D+'sales.csv',parse_dates=['TransactionDateTime']); r=pd.read_csv(D+'restocks.csv',parse_dates=['RestockDate']); mp=pd.read_csv(D+'machine_products.csv')
m=m.merge(pl,on='PlatformID')
s=s.merge(p,on='ProductID').merge(m,on='MachineID')
s['Rev']=s.Quantity*s.UnitPrice; s['Cost']=s.Quantity*s.UnitCost; s['Profit']=s.Rev-s.Cost
s['Month']=s.TransactionDateTime.dt.to_period('M').astype(str)
s['Date']=s.TransactionDateTime.dt.normalize()
out={}
days=(s.Date.max()-s.Date.min()).days+1
out['kpi']=dict(revenue=round(s.Rev.sum(),2),profit=round(s.Profit.sum(),2),margin=round(s.Profit.sum()/s.Rev.sum(),4),
  units=int(s.Quantity.sum()),avg_ticket=round(s.Rev.sum()/len(s),2),machines=len(m),products=len(p),days=days,
  restock_spend=round(r.TotalCost.sum(),2),start=str(s.Date.min().date()),end=str(s.Date.max().date()))
mo=s.groupby('Month').agg(rev=('Rev','sum'),profit=('Profit','sum'),units=('Quantity','sum')).reset_index()
out['monthly']=mo.round(2).to_dict('records')
# machines
mg=s.groupby(['MachineID','LocationName','LocationType','PlatformName']).agg(rev=('Rev','sum'),profit=('Profit','sum'),units=('Quantity','sum')).reset_index()
mg['margin']=mg.profit/mg.rev; mg['profit_per_day']=mg.profit/days
# last 90 vs prior 90 trend
end=s.Date.max(); a=s[s.Date>end-pd.Timedelta(days=90)]; b=s[(s.Date<=end-pd.Timedelta(days=90))&(s.Date>end-pd.Timedelta(days=180))]
mg=mg.merge(a.groupby('MachineID').Profit.sum().rename('p_last90'),on='MachineID').merge(b.groupby('MachineID').Profit.sum().rename('p_prev90'),on='MachineID')
mg['trend']=mg.p_last90/mg.p_prev90-1
out['machines']=mg.sort_values('profit',ascending=False).round(4).to_dict('records')
# products
pg=s.groupby(['ProductName','Category','UnitCost','RetailPrice']).agg(rev=('Rev','sum'),profit=('Profit','sum'),units=('Quantity','sum')).reset_index()
pg['margin']=pg.profit/pg.rev; pg['unit_profit']=pg.RetailPrice-pg.UnitCost
out['products']=pg.sort_values('profit',ascending=False).round(4).to_dict('records')
cg=s.groupby('Category').agg(rev=('Rev','sum'),profit=('Profit','sum'),units=('Quantity','sum')).reset_index()
out['categories']=cg.sort_values('profit',ascending=False).round(2).to_dict('records')
# heatmap weekday x hour (units)
s['dow']=s.TransactionDateTime.dt.dayofweek; s['hr']=s.TransactionDateTime.dt.hour
hm=s.groupby(['dow','hr']).Quantity.sum().reset_index()
out['heat']=hm.values.tolist()
out['payments']=s.PaymentMethod.value_counts().to_dict()
# slot velocity: last 28 days
L=s[s.Date>end-pd.Timedelta(days=28)]
v=L.groupby(['MachineID','ProductID']).Quantity.sum().rename('u28').reset_index()
sl=mp.merge(v,on=['MachineID','ProductID'],how='left').fillna({'u28':0}).merge(p[['ProductID','ProductName','UnitCost','RetailPrice']],on='ProductID').merge(m[['MachineID','LocationName']],on='MachineID')
sl['per_day']=sl.u28/28; sl['days_to_empty']=sl.SlotCapacity/sl.per_day.replace(0,float('nan'))
sl['profit28']=sl.u28*(sl.RetailPrice-sl.UnitCost)
fast=sl[sl.days_to_empty<7].sort_values('days_to_empty')
slow=sl[sl.per_day<0.15].sort_values('profit28')
out['slots_total']=len(sl)
out['fast']=fast[['LocationName','ProductName','SlotCapacity','per_day','days_to_empty']].round(2).to_dict('records')
out['slow']=slow[['LocationName','ProductName','SlotCapacity','per_day','profit28']].round(2).to_dict('records')
# visit plan per machine: median days_to_empty across its slots -> suggested visits/week
vp=sl.groupby(['MachineID','LocationName']).agg(min_days=('days_to_empty','min'),med_days=('days_to_empty','median'),units_day=('per_day','sum')).reset_index()
out['visits']=vp.round(2).to_dict('records')
# restock vs sold reconciliation (year)
rs=r.groupby('MachineID').QuantityAdded.sum().rename('loaded'); sd=s.groupby('MachineID').Quantity.sum().rename('sold')
rec=pd.concat([rs,sd],axis=1).reset_index().merge(m[['MachineID','LocationName']],on='MachineID'); rec['gap']=rec.loaded-rec.sold; rec['gap_pct']=rec.gap/rec.loaded
out['recon']=rec.round(4).to_dict('records')
# monthly profit per machine (for the per-machine trend chart)
t=s.pivot_table(index=['MachineID','LocationName'],columns='Month',values='Profit',aggfunc='sum').round(2)
out['months']=list(t.columns)
out['mm']=[{'id':i[0],'name':i[1],'vals':list(r.values)} for i,r in t.iterrows()]
json.dump(out,open(os.path.join(os.path.dirname(__file__),'data.json'),'w'),default=str)
print(json.dumps(out['kpi'],indent=1)); sys.exit(0); print(pd.DataFrame(out['monthly'])); print(mg[['LocationName','profit','margin','trend']])
print(pg[['ProductName','profit','units','margin']].sort_values('profit'))
print('fast',len(fast)); print(fast.head(10)[['LocationName','ProductName','days_to_empty']]); print('slow',len(slow)); print(slow.head(10)[['LocationName','ProductName','per_day']])
print(rec); print(vp)
