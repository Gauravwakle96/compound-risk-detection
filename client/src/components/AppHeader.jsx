import { useState } from 'react';
import { formatUtcClock } from '../utils/format.js';
const NAV=[
{id:'overview',label:'Overview',path:'/',icon:'⌂'},
{id:'risk-intelligence',label:'Risk Intelligence',path:'/risk-intelligence',icon:'✳'},
{id:'facility',label:'Facility',path:'/facility',icon:'◇'},
{id:'incidents',label:'Incidents',path:'/incidents',icon:'◎'},
{id:'simulator',label:'Simulator',path:'/simulator',icon:'◈'},
{id:'analytics',label:'Analytics',path:'/analytics',icon:'▥'},
{id:'reports',label:'Reports',path:'/reports',icon:'▤'},
{id:'demo',label:'Guided Demo',path:'/demo',icon:'▷'}
];
export default function AppHeader({asOf,windowMinutes,onWindowChange,windowUpdating=false,openAlertCount=0,activeView='overview',onNavigate,errorMessage=null,onDismissError,soundEnabled=false,onSoundChange}) {
 const [expanded,setExpanded]=useState(false);
 return <>
  <aside className={`nexus-dock ${expanded?'expanded':''}`} aria-label="Main navigation">
   <button className="nexus-brand" onClick={()=>setExpanded(v=>!v)} aria-label="Toggle navigation"><span className="brand-mark"><i/><i/><i/></span><span className="sr-only">Compound Risk Monitor</span>{expanded&&<span className="brand-word">NEXUS<small>COMPOUND RISK INTELLIGENCE</small></span>}<b>{expanded?'‹':'›'}</b></button>
   <div className="dock-label">{expanded?'WORKSPACE':''}</div>
   <nav>{NAV.map(n=><button key={n.id} title={n.label} aria-label={n.label} aria-current={activeView===n.id?'page':undefined} className={`dock-link ${activeView===n.id?'active':''}`} onClick={()=>onNavigate(n.path)}><span>{n.icon}</span>{expanded&&n.label}{n.id==='incidents'&&openAlertCount>0&&<small>{openAlertCount}</small>}</button>)}</nav>
   {expanded&&<div className="dock-footer"><i/> NEXUS workspace</div>}
  </aside>
  <header className="nexus-topbar"><div className="mobile-brand"><span className="brand-mark"><i/><i/><i/></span>NEXUS</div><div className="crumb">WORKSPACE <b>/</b> {({overview:'OVERVIEW','risk-intelligence':'RISK INTELLIGENCE',facility:'FACILITY',incidents:'INCIDENTS',simulator:'SIMULATOR',analytics:'ANALYTICS',reports:'REPORTS',demo:'GUIDED DEMO'}[activeView]||activeView.toUpperCase())}</div><div className="top-actions"><button type="button" className={`sound-toggle ${soundEnabled?"enabled":""}`} onClick={onSoundChange} aria-pressed={soundEnabled}>{soundEnabled?"Alerts on":"Alerts muted"} ◖</button><span className="synthetic"><i/> SIMULATED DATA · SYNTHETIC EVENTS</span><label>Window <select aria-label="Correlation time window (minutes)" value={windowMinutes} disabled={windowUpdating} onChange={e=>onWindowChange(Number(e.target.value))}>{[5,10,15,30,60].map(n=><option key={n} value={n}>{n} min</option>)}</select></label><div className="watermark"><small>EVENT WATERMARK</small><b>{formatUtcClock(asOf)}</b></div></div></header>
  {errorMessage&&<div className="nexus-error" role="alert">{errorMessage}<button onClick={onDismissError}>Dismiss</button></div>}
 </>;
}
