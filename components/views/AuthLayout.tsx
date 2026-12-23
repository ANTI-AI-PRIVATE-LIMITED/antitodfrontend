import React from 'react'
import { LegalLinks } from './LegalView'
import { AuthShield3D } from './AuthShield3D'
import './auth.css'

function Signal({signup}: {signup:boolean}) {
  return <aside className="signal" aria-hidden="true">
    <AuthShield3D signup={signup} />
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
