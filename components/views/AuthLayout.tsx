import React from 'react'
import { LegalLinks } from './LegalView'
import './auth.css'

function Signal({signup}: {signup:boolean}) {
  const canvas = React.useRef<HTMLCanvasElement>(null)
  React.useEffect(()=>{
    const ctx=canvas.current?.getContext('2d')
    if(!ctx)return
    const tau=2*Math.PI
    ctx.setTransform(2,0,0,2,720,720)
    ctx.clearRect(-360,-360,720,720)
    // Depth-sort the cross sections of a continuous signal loop.
    const rings=Array.from({length:390},(_,i)=>{
      const t=tau*i/390
      const r=188+66*Math.cos(3*t)
      return {t,x:r*Math.cos(2*t),y:r*Math.sin(2*t),z:Math.sin(3*t)}
    })
    for(const {x,y,z,t} of rings.sort((a,b)=>a.z-b.z)){
      ctx.beginPath()
      const radius=76+14*Math.cos(3*t+.6)
      ctx.ellipse(x,y,radius,radius*(signup?.73:.9),t*4,0,tau)
      ctx.fillStyle='#100e10'
      ctx.fill()
      ctx.strokeStyle='rgb('+(195+60*z)+','+(47+26*z)+','+(43+18*z)+')'
      ctx.lineWidth=1.55
      ctx.stroke()
    }
  },[signup])
  return <aside className="signal" aria-hidden="true">
    <div>Antitode Labs <span>+ &nbsp; + &nbsp; +</span></div>
    <canvas ref={canvas} width="1440" height="1440"/>
    <div>Threat intelligence &amp; honeypot operations <span>Fig. 0{signup?2:1}</span></div>
  </aside>
}

export function AuthLayout({children,signup=false}:React.PropsWithChildren<{signup?:boolean}>){
 return <main className={'access '+(signup?'register':'signin')}>
   <section className="access-panel">
    <header><img src="/logo-mark.png" alt="" width="32" height="32"/>Antitode</header>
    <div className="access-body">{children}</div>
    <footer><LegalLinks/></footer>
   </section>
   <Signal signup={signup}/>
 </main>
}
