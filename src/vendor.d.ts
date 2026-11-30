/// <reference types="vite/client" />
declare module 'nerdamer/all' {
 interface Expression { toString:()=>string; toTeX:()=>string; evaluate:()=>Expression; }
 interface Nerdamer { (expression:string,subs?:Record<string,string|number>):Expression; }
 const nerdamer:Nerdamer;export default nerdamer;
}
