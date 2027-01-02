const origin='https://shopholong.com'
const plain=s=>s.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim()
async function read(path){
  const res=await fetch(origin+path,{signal:AbortSignal.timeout(12000)})
  if(!res.ok)throw Error('HTTP '+res.status)
  return res.text()
}
async function collect(){
  const home=await read('/')
  const jobs=[], counts=new Map(), rows=new Map()
  for(const [,path,card] of home.matchAll(/href="(\/danh-muc\/acc-[\w-]+)"[^>]*>(.*?)<\/a>/gs)){
    const n=Number(plain(card).match(/Còn lại:\s*([\d.,]+)/)?.[1]?.replace(/[.,]/g,''))
    if(!Number.isInteger(n)||n>10000)throw Error('count')
    if(counts.has(path))continue
    counts.set(path,n)
    for(let p=1;p<=Math.ceil(n/20);p++)jobs.push(path+'?trang='+p)
  }
  if(counts.size<3)throw Error('categories')
  const now=new Date().toISOString()
  async function worker(){
    while(jobs.length){
      const html=await read(jobs.shift())
      for(const [,card] of html.matchAll(/href="\/acc\/[\w-]+"[^>]*>(.*?)<\/a>/gs)){
        const text=plain(card)
        const code=text.match(/#\s*(\d+)/)?.[1]
        const amount=text.match(/([\d.]+)đ(?: [\d.]+đ)? Mua ngay/)?.[1]
        const image=decodeURIComponent(card.match(/image\?url=([^&"]+)/)?.[1]||'')
        const price=Number(amount?.replaceAll('.',''))+150000
        if(!code||!Number.isSafeInteger(price)||!/^https:\/\/cdn\.shopholong\.com\/[\w./-]+$/.test(image))throw Error('card')
        const id='KKL'+code
        rows.set(id,{id,title:id,price,old_price:Math.round(price*100/69),image,status:'Còn hàng',notes:'',has_delivery_credentials:true,game_type:'lien-quan',created_at:now,updated_at:now})
      }
      await new Promise(resolve=>setTimeout(resolve,300))
    }
  }
  await Promise.all([worker(),worker()])
  if(rows.size!==[...counts.values()].reduce((a,b)=>a+b,0))throw Error('incomplete')
  return {
  accounts: [...rows.values()].filter(acc => acc.price < 1950000)
}
}
let pending
module.exports=async function handler(req,res){
  if(req.method!=='GET')return res.status(405).end()
  try{
    pending??=collect().finally(()=>{pending=null})
    const data=await pending
    res.setHeader('Cache-Control','public, max-age=0, s-maxage=300, stale-while-revalidate=60')
    return res.status(200).json(data)
  }catch(e){
    console.error(e.message)
    res.setHeader('Cache-Control','no-store')
    return res.status(502).json({error:'Chưa lấy được danh sách Hồ Long'})
  }
}
