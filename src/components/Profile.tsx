'use client';
import {useState,useEffect} from 'react';
import {SlidersHorizontal} from 'lucide-react';
import {profiles,type Profile} from '../lib/routing';
import './profile.css';

const KEY='forma.profile.v1';
const labels:Record<Profile,string>={auto:'自动',fast:'快速',deep:'深度'};
const hints:Record<Profile,string>={
 auto:'自动识别问候/提问，并按需求复杂度选择构建强度',
 fast:'小改动：关闭深度思考，精简步骤与上下文，更快更省',
 deep:'新建或复杂应用：完整步骤与深度思考',
};

export function useProfile():[Profile,(p:Profile)=>void]{
 const [value,setValue]=useState<Profile>('auto');
 useEffect(()=>{try{const saved=sessionStorage.getItem(KEY);if(saved&&(profiles as readonly string[]).includes(saved))setValue(saved as Profile);}catch{}},[]);
 const choose=(p:Profile)=>{setValue(p);try{sessionStorage.setItem(KEY,p);}catch{}};
 return [value,choose];
}

// chat 不暴露给用户：它由「自动」档对明显非构建输入自动识别。
export function ProfilePicker({value,onChange,disabled}:{value:Profile;onChange:(p:Profile)=>void;disabled?:boolean}){
 return <label className="profile-picker" title={hints[value]}><SlidersHorizontal size={14} aria-hidden="true"/><select aria-label="构建档位" value={value} disabled={disabled} onChange={e=>onChange(e.target.value as Profile)}>{profiles.map(p=><option key={p} value={p}>{labels[p]}</option>)}</select></label>;
}
