import React,{useSyncExternalStore,useEffect} from 'react';
import {subscribe,getLanguage,setLanguage} from './index.js';
import {OfflineBanner} from '../Offline.jsx';
class Guard extends React.Component{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true}}
 componentDidCatch(error){console.error('ui_crash',error&&error.message)}
 render(){
  if(!this.state.failed)return this.props.children;
  const ru=getLanguage()==='ru';
  return <div role="alert" style={{padding:'48px 24px',textAlign:'center',font:'16px system-ui,sans-serif'}}><h1 style={{fontSize:20}}>{ru?'Произошла ошибка':'Kutilmagan xatolik yuz berdi'}</h1><p>{ru?'Обновите страницу, чтобы продолжить.':'Davom etish uchun sahifani yangilang.'}</p><button type="button" onClick={()=>location.reload()} style={{padding:'10px 20px',cursor:'pointer'}}>{ru?'Обновить':'Yangilash'}</button></div>
 }
}
export function LanguageRoot({render}){
 const language=useSyncExternalStore(subscribe,getLanguage,getLanguage);
 useEffect(()=>{document.documentElement.lang=language;document.title=language==='ru'?'Zulfon — Кабинет управления':'Zulfon — Boshqaruv kabineti'},[language]);
 return <><div className="language-switch" role="group" aria-label={language==='ru'?'Язык интерфейса':'Interfeys tili'}><button type="button" lang="uz" aria-pressed={language==='uz'} onClick={()=>setLanguage('uz')}>O‘z</button><button type="button" lang="ru" aria-pressed={language==='ru'} onClick={()=>setLanguage('ru')}>Рус</button></div><OfflineBanner/><Guard>{render(language)}</Guard></>;
}
