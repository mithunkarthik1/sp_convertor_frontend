import { Code2 } from 'lucide-react';

export default function Navbar({ theme = 'light' }) {
  const isDark = theme === 'dark';

  return (
    <header
      className={`sticky top-0 z-30 flex h-14 shrink-0 items-center border-b px-4 backdrop-blur-xs transition-colors sm:px-6 ${
        isDark
          ? 'border-slate-800 bg-slate-900/95'
          : 'border-slate-200/90 bg-white/95'
      }`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#05b876] to-[#049660] text-white shadow-xs shadow-emerald-600/20">
          <Code2 className="h-4.5 w-4.5" aria-hidden="true" />
        </span>
        <h1
          className={`truncate text-[17px] font-bold tracking-tight ${
            isDark ? 'text-slate-100' : 'text-slate-900'
          }`}
        >
          SP Convertor
        </h1>
      </div>
    </header>
  );
}
