// Staging only. No public student or grading endpoints.
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname
    const reply=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
    if(request.method!=='GET') return reply(405,{ok:false})
    if(path!=='/health') return reply(404,{ok:false})
    try {
      for(const db of [env.CABINET,env.GENERATOR]){
        const row=await db.prepare('SELECT 1 AS ready').first()
        if(row?.ready!==1) throw Error()
      }
      return reply(200,{ok:true})
    } catch { return reply(503,{ok:false}) }
  }
}
