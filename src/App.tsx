import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ToastProvider } from '@/components/ui/Toast'
import { Layout } from '@/components/Layout'
import BooksPage from '@/routes/BooksPage'
import PronunciationPage from '@/routes/PronunciationPage'
import SearchPage from '@/routes/SearchPage'
import TeacherGrammarPage from '@/routes/TeacherGrammarPage'
import TeacherPhrasesPage from '@/routes/TeacherPhrasesPage'
import TeacherScenarioPage from '@/routes/TeacherScenarioPage'
import TrainingPage from '@/routes/TrainingPage'
import VocabListPage from '@/routes/VocabListPage'

function App() {
  return (
    <ToastProvider>
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <Routes>
          <Route path="/" element={<Layout />}>
            <Route index element={<Navigate to="/search" replace />} />
            <Route path="search" element={<SearchPage />} />
            <Route path="search/:word" element={<SearchPage />} />
            <Route path="vocab" element={<VocabListPage />} />
            <Route path="books" element={<BooksPage />} />
            <Route path="training" element={<TrainingPage />} />
            <Route path="pronunciation" element={<PronunciationPage />} />
            <Route path="teacher-phrases" element={<TeacherPhrasesPage />} />
            <Route path="teacher-grammar" element={<TeacherGrammarPage />} />
            <Route path="teacher-scenario" element={<TeacherScenarioPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  )
}

export default App
