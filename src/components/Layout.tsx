import { cn } from '@/lib/utils'
import { BookOpen, GraduationCap, Layers, MessageCircle, Mic, Search } from 'lucide-react'
import { useEffect } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAppStore } from '@/store/appStore'

const navItems = [
  { path: '/search', label: '查词', icon: Search },
  { path: '/vocab', label: '单词表', icon: BookOpen },
  { path: '/books', label: '词书', icon: Layers },
  { path: '/training', label: '训练', icon: GraduationCap },
  { path: '/pronunciation', label: '发音', icon: Mic },
  { path: '/teacher-phrases', label: '教师用语', icon: MessageCircle },
]

export function Layout() {
  const location = useLocation()
  const loadVocabItems = useAppStore((s) => s.loadVocabItems)

  useEffect(() => {
    void loadVocabItems()
  }, [loadVocabItems])

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [location.pathname])

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-600 text-white">
              <BookOpen className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold text-slate-900">VocabMaster</span>
          </div>
          <nav className="hidden md:flex md:items-center md:gap-1">
            {navItems.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary-50 text-primary-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                  )
                }
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="flex-1 px-4 pb-24 pt-6 md:pb-8">
        <div className="mx-auto max-w-6xl">
          <Outlet />
        </div>
      </main>

      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white md:hidden">
        <div className="mx-auto flex max-w-lg justify-around py-1.5">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center gap-0.5 px-2 py-1.5 text-[11px] font-medium transition-colors',
                  isActive ? 'text-primary-600' : 'text-slate-500',
                )
              }
            >
              <item.icon className="h-5 w-5" />
              {item.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
