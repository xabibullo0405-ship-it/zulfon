import React,{useEffect,useState} from 'react';
import {ui} from './i18n/index.js';
export function OfflineBanner(){
 const [online,setOnline]=useState(()=>typeof navigator==='undefined'||navigator.onLine!==false);
 useEffect(()=>{const on=()=>setOnline(true),off=()=>setOnline(false);window.addEventListener('online',on);window.addEventListener('offline',off);return()=>{window.removeEventListener('online',on);window.removeEventListener('offline',off)}},[]);
 return online?null:<div className="offline-banner" role="status">{ui('Internet yo‘q. Yangi hisobotlar qurilmada saqlanadi va internet qaytganda yuboriladi.')}</div>;
}
