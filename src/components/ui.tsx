import React from 'react';
import { cn } from '@/app/utils';

export function Button({
  className,
  variant = 'solid',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'solid' | 'ghost' | 'danger' | 'outline' }) {
  const variants = {
    solid: 'bg-[#2563eb] text-white hover:bg-[#1d4ed8]',
    ghost: 'bg-transparent text-slate-700 hover:bg-slate-100',
    danger: 'bg-[#d9464f] text-white hover:bg-[#ef6b72]',
    outline: 'border border-slate-300 bg-white/80 text-slate-700 hover:bg-slate-50',
  } as const;
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-full px-3.5 py-2 text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-[#2563eb]/25 disabled:cursor-not-allowed disabled:opacity-50',
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'w-full rounded-full border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-[#2563eb]/40',
        props.className,
      )}
      {...props}
    />
  );
}

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('rounded-[20px] border border-slate-200 bg-[rgba(255,255,255,0.92)] shadow-[0_18px_50px_rgba(15,23,42,0.08)] backdrop-blur-xl', className)} {...props} />;
}

export function Badge({
  tone = 'muted',
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { tone?: 'muted' | 'green' | 'gray' | 'red' | 'amber' }) {
  const tones = {
    muted: 'bg-slate-100 text-slate-600',
    green: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
    gray: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
    red: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
    amber: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
  } as const;
  return <span className={cn('rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-wide', tones[tone], className)} {...props} />;
}

export function TabButton({
  active,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      className={cn(
        'rounded-full px-3.5 py-2 text-sm font-medium transition',
        active ? 'bg-slate-200 text-slate-900 ring-1 ring-slate-300' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900',
        className,
      )}
      {...props}
    />
  );
}

export function SectionHeader({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <h2 className="text-[17px] font-semibold tracking-tight text-slate-900">{title}</h2>
        {subtitle ? <p className="mt-1 text-sm leading-6 text-slate-500">{subtitle}</p> : null}
      </div>
      {children}
    </div>
  );
}
