import type {Metadata} from 'next';
import './globals.css';
import {Suspense} from 'react';
import {AppShell} from '../components/AppShell';
import '../components/ui-foundation.css';
export const metadata:Metadata={title:'Forma — 把想法变成应用',description:'基础 AI 应用构建器：对话、代码、隔离预览与本地持久化。'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="zh-CN"><body><Suspense fallback={<div className="loading-screen"><span>正在打开空间…</span></div>}><AppShell>{children}</AppShell></Suspense></body></html>;}
