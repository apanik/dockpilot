import React from 'react';
import { cn } from '@/app/utils';

export function Table({
  columns,
  children,
}: {
  columns: string;
  children: React.ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-[20px] border border-slate-200 bg-white shadow-[0_18px_50px_rgba(15,23,42,0.08)] backdrop-blur-xl">
      <div className={`grid gap-0 border-b border-slate-200 px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 ${columns}`}>
        {children && React.Children.count(children) ? children : null}
      </div>
    </div>
  );
}

export function TableHeader({ className, children }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('text-left', className)}>{children}</div>;
}

export function TableBody({ children }: { children: React.ReactNode }) {
  return <div>{children}</div>;
}

export function TableRow({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLButtonElement> & { asButton?: boolean }) {
  return (
    <button
      className={cn(
        'table-row-hover grid w-full items-start gap-0 border-b border-slate-200 px-4 py-3 text-left text-sm text-slate-700 last:border-b-0',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
