import { useState, useEffect, useLayoutEffect, lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Outlet, useLocation, Navigate } from 'react-router-dom'
import { AnimatePresence } from 'framer-motion'
import { Toaster } from 'react-hot-toast'
import CartDrawer from './components/CartDrawer'
import { AdminAuthCallbackRedirect } from './components/AdminAuthCallbackRedirect'
import { PublicServiceGuard } from './components/PublicServiceGuard'
import { RouteFallback } from './components/RouteFallback'
import { useCart } from './lib/cart.store'
import { useLrcWebshop } from './hooks/useLrcWebshop'
import { ErrorBoundary } from './ErrorBoundary'
import LoginModal from './components/LoginModal'
import RegisterModal from './components/RegisterModal'
import { useGlobalScrollAnimations } from './hooks/useGlobalScrollAnimations'
import { useThemeStore } from './lib/theme.store'
import { AllDepartmentsPreviewContext } from './hooks/usePublicDepartmentVisibility'
import { AdminDepartmentPreviewContext } from './providers/AdminDepartmentPreviewContext'
import MainLayout from './layouts/MainLayout'
import AdminLayout from './layouts/AdminLayout'
import HomePage from './pages/HomePage'
import AdminRoute from './components/AdminRoute'
import { AdminAuthProvider } from './providers/AdminAuthProvider'
import CookieBanner from './components/CookieBanner'
import NotFoundPage from './pages/NotFoundPage'

const LRCPage = lazy(() => import('./pages/LRCPage'))
const LrcInquiryPage = lazy(() => import('./pages/LrcInquiryPage'))
const InterijeriPage = lazy(() => import('./pages/InterijeriPage'))
const InterijeriClientsPage = lazy(() => import('./pages/InterijeriClientsPage'))
const InterijeriStolariPage = lazy(() => import('./pages/InterijeriStolariPage'))
const WebAtelierPage = lazy(() => import('./pages/WebAtelierPage'))
const WebAtelierInquiryPage = lazy(() => import('./pages/WebAtelierInquiryPage'))
const WebAtelierDemoPage = lazy(() => import('./pages/WebAtelierDemoPage'))
const AboutPage = lazy(() => import('./pages/AboutPage'))
const ContactPage = lazy(() => import('./pages/ContactPage'))
const FAQPage = lazy(() => import('./pages/FAQPage'))
const CjeniciPage = lazy(() => import('./pages/CjeniciPage'))
const CjeniciInterijeriPage = lazy(() => import('./pages/CjeniciInterijeriPage'))
const PublicProjectVrPage = lazy(() => import('./pages/PublicProjectVrPage'))

const AdminLoginPage = lazy(() => import('./pages/AdminLoginPage'))
const AdminSettingsPage = lazy(() => import('./pages/AdminSettingsPage'))
const AdminLrcProductsPage = lazy(() => import('./pages/AdminLrcProductsPage'))
const AdminLrcHomepageImagesPage = lazy(() => import('./pages/AdminLrcHomepageImagesPage'))
const AdminLrcInquiriesPage = lazy(() => import('./pages/AdminLrcInquiriesPage'))
const AdminInteriorsProjectsPage = lazy(() => import('./pages/AdminInteriorsProjectsPage'))
const AdminInteriorsProjectDetailPage = lazy(
  () => import('./pages/AdminInteriorsProjectDetailPage')
)
const AdminPortfolioPage = lazy(() => import('./pages/AdminPortfolioPage'))
const AdminReviewsPage = lazy(() => import('./pages/AdminReviewsPage'))
const AdminWebAtelierInquiriesPage = lazy(() => import('./pages/AdminWebAtelierInquiriesPage'))
const AdminWebAtelierInquiryDetailPage = lazy(
  () => import('./pages/AdminWebAtelierInquiryDetailPage'),
)
const AdminWebAtelierOffersPage = lazy(() => import('./pages/AdminWebAtelierOffersPage'))
const AdminWebAtelierOfferDetailPage = lazy(() => import('./pages/AdminWebAtelierOfferDetailPage'))
const AdminWebAtelierProjectsPage = lazy(() => import('./pages/AdminWebAtelierProjectsPage'))
const AdminWebAtelierProjectDetailPage = lazy(
  () => import('./pages/AdminWebAtelierProjectDetailPage'),
)
const AdminAvailabilityPage = lazy(() => import('./pages/AdminAvailabilityPage'))
const AdminSitePreviewPage = lazy(() => import('./pages/AdminSitePreviewPage'))
const AdminForgotPasswordPage = lazy(() => import('./pages/AdminForgotPasswordPage'))
const AdminResetPasswordPage = lazy(() => import('./pages/AdminResetPasswordPage'))
const WebAtelierProjectTrackingPage = lazy(() => import('./pages/WebAtelierProjectTrackingPage'))
const OstaviRecenzijuPage = lazy(() => import('./pages/OstaviRecenzijuPage'))
const PolitikaPrivatnostiPage = lazy(() => import('./pages/PolitikaPrivatnostiPage'))
const StarlinkHrvatskaPage = lazy(() => import('./pages/StarlinkHrvatskaPage'))
const WebAtelierDevPreviewPage = import.meta.env.DEV
  ? lazy(() => import('./pages/WebAtelierDevPreviewPage'))
  : null
const WebAtelierDevPriceListPage = import.meta.env.DEV
  ? lazy(() => import('./pages/WebAtelierDevPriceListPage'))
  : null
const WebAtelierDevPagePreview = import.meta.env.DEV
  ? lazy(() => import('./pages/WebAtelierDevPagePreview'))
  : null
const CjeniciDevPreviewPage = import.meta.env.DEV
  ? lazy(() => import('./pages/CjeniciDevPreviewPage'))
  : null

// Routes component with AnimatePresence
function AnimatedRoutes({
  language,
  cartCount,
  onLanguageChange,
  onCartClick,
  showCart,
}: {
  language: 'hr' | 'en'
  cartCount: number
  onLanguageChange: (lang: 'hr' | 'en') => void
  onCartClick: () => void
  showCart: boolean
}) {
  const location = useLocation()
  const adminRoute = /^\/admin(?:\/|$)/.test(location.pathname)
  const publicTheme = useThemeStore(state => state.theme)
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', !adminRoute && publicTheme === 'dark')
  }, [adminRoute, publicTheme])
  // Avoid remounting the whole route tree between admin URLs (better dashboard UX).
  // Public URLs still key by pathname so AnimatePresence + page exits behave as before.
  const routeKey = location.pathname.startsWith('/admin') ? '/admin' : location.pathname

  // Scroll restoration on route change.
  // - No hash → instant scroll to top so form pages open at the beginning.
  // - Hash present → let the hash target scroll into view (e.g. /#portfolio).
  useEffect(() => {
    const { hash } = location
    if (!hash) {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
      return
    }

    const id = hash.slice(1)
    let attempts = 0
    let frame = 0
    let finished = false

    const scrollToTarget = () => {
      const target = document.getElementById(id)
      if (!target) return false

      target.scrollIntoView({ behavior: 'auto', block: 'start' })
      attempts += 1
      // Lazy pages can grow after the first paint; keep aligning briefly.
      if (attempts < 12) {
        frame = window.requestAnimationFrame(() => {
          if (!finished) scrollToTarget()
        })
      } else {
        finished = true
      }
      return true
    }

    if (scrollToTarget()) {
      return () => {
        finished = true
        window.cancelAnimationFrame(frame)
      }
    }

    // Lazy routes and public-service guards can mount the target after navigation.
    const observer = new MutationObserver(() => {
      if (scrollToTarget()) {
        observer.disconnect()
        window.clearTimeout(timeout)
      }
    })
    const timeout = window.setTimeout(() => {
      observer.disconnect()
      finished = true
    }, 10000)
    observer.observe(document.body, { childList: true, subtree: true })

    return () => {
      finished = true
      observer.disconnect()
      window.clearTimeout(timeout)
      window.cancelAnimationFrame(frame)
    }
  }, [location])

  const publicLayout = (
    <MainLayout language={language} onLanguageChange={onLanguageChange}
      cartItemCount={cartCount} onCartClick={onCartClick} showCart={showCart} />
  )

  return (
    <AnimatePresence mode="wait">
      <Suspense fallback={<RouteFallback />}>
        <Routes location={location} key={routeKey}>
          <Route element={publicLayout}>
            <Route path="/" element={<HomePage language={language} />} />
            <Route
              path="/lrc"
              element={
                <PublicServiceGuard service="lrc" language={language}>
                  <Outlet />
                </PublicServiceGuard>
              }
            >
              <Route index element={<LRCPage language={language} />} />
              <Route path="upit" element={<LrcInquiryPage language={language} />} />
            </Route>
            <Route
              path="/interijeri"
              element={
                <PublicServiceGuard service="interiors" language={language}>
                  <Outlet />
                </PublicServiceGuard>
              }
            >
              <Route index element={<InterijeriPage language={language} />} />
              <Route path="klijenti" element={<InterijeriClientsPage language={language} />} />
              <Route path="stolari" element={<InterijeriStolariPage language={language} />} />
            </Route>
            <Route
              path="/web-atelier"
              element={
                <PublicServiceGuard service="webAtelier" language={language}>
                  <Outlet />
                </PublicServiceGuard>
              }
            >
              <Route index element={<WebAtelierPage language={language} />} />
              <Route path="upit" element={<WebAtelierInquiryPage language={language} />} />
              <Route path="demo/:slug" element={<WebAtelierDemoPage language={language} />} />
            </Route>
            <Route path="/o-nama" element={<AboutPage language={language} />} />
            <Route path="/kontakt" element={<ContactPage language={language} />} />
            <Route path="/faq" element={<FAQPage language={language} />} />
            <Route
              path="/cjenici/interijeri"
              element={
                <PublicServiceGuard service="interiors" language={language}>
                  <CjeniciInterijeriPage language={language} />
                </PublicServiceGuard>
              }
            />
            <Route path="/cjenici" element={<CjeniciPage language={language} />} />
            <Route path="/vr/:projectId" element={<PublicProjectVrPage />} />
            {/* Token-auth status view; outside Web Atelier public launch guard.
                Bare /pracenje-projekta supports post-scrub sessionStorage restore. */}
            <Route path="/pracenje-projekta" element={<WebAtelierProjectTrackingPage />} />
            <Route path="/pracenje-projekta/:token" element={<WebAtelierProjectTrackingPage />} />
            <Route
              path="/ostavi-recenziju"
              element={<OstaviRecenzijuPage language={language} />}
            />
            <Route
              path="/politika-privatnosti"
              element={<PolitikaPrivatnostiPage language={language} />}
            />
            <Route
              path="/starlink-hrvatska"
              element={<StarlinkHrvatskaPage language={language} />}
            />
            {import.meta.env.DEV && WebAtelierDevPagePreview ? (
              <Route
                path="/dev/web-atelier"
                element={<WebAtelierDevPagePreview language={language} />}
              />
            ) : null}
            {import.meta.env.DEV && WebAtelierDevPagePreview ? (
              <Route
                path="/dev/web-atelier/demo/:slug"
                element={<WebAtelierDemoPage language={language} enableInquiryLinks={false} />}
              />
            ) : null}
            {import.meta.env.DEV && CjeniciDevPreviewPage ? (
              <Route
                path="/dev/cjenici"
                element={<CjeniciDevPreviewPage language={language} />}
              />
            ) : null}
            {import.meta.env.DEV && WebAtelierDevPriceListPage ? (
              <Route
                path="/dev/cjenici/web-atelier"
                element={<WebAtelierDevPriceListPage language={language} />}
              />
            ) : null}
            {import.meta.env.DEV && WebAtelierDevPreviewPage ? (
              <Route
                path="/dev/web-atelier-pregled"
                element={<WebAtelierDevPreviewPage language={language} />}
              />
            ) : null}
            <Route path="*" element={<NotFoundPage language={language} />} />
          </Route>

          <Route element={
            <AdminRoute publicLayout>
              <AllDepartmentsPreviewContext.Provider value={true}>
                <AdminDepartmentPreviewContext.Provider value={true}>
                  {publicLayout}
                </AdminDepartmentPreviewContext.Provider>
              </AllDepartmentsPreviewContext.Provider>
            </AdminRoute>
          }>
            <Route path="/pregled/naslovnica" element={<HomePage language={language} />} />
          </Route>

          {/* Admin routes - no public header/footer; login/recovery outside AdminRoute */}
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/admin/forgot-password" element={<AdminForgotPasswordPage />} />
          <Route path="/admin/reset-password" element={<AdminResetPasswordPage />} />
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <AdminLayout />
              </AdminRoute>
            }
          >
            <Route index element={<Navigate to="preview" replace />} />
            <Route path="settings" element={<AdminSettingsPage />} />
            <Route path="preview" element={<AdminSitePreviewPage />} />
            <Route path="lrc-products" element={<AdminLrcProductsPage />} />
            <Route path="lrc-homepage-images" element={<AdminLrcHomepageImagesPage />} />
            <Route path="lrc-inquiries" element={<AdminLrcInquiriesPage />} />
            <Route path="interiors-projects" element={<AdminInteriorsProjectsPage />} />
            <Route path="interiors-projects/:id" element={<AdminInteriorsProjectDetailPage />} />
            <Route path="portfolio" element={<AdminPortfolioPage />} />
            <Route path="reviews" element={<AdminReviewsPage />} />
            <Route path="web-atelier-inquiries" element={<AdminWebAtelierInquiriesPage />} />
            <Route path="web-atelier-inquiries/:id" element={<AdminWebAtelierInquiryDetailPage />} />
            <Route path="web-atelier-offers" element={<AdminWebAtelierOffersPage />} />
            <Route path="web-atelier-offers/:id" element={<AdminWebAtelierOfferDetailPage />} />
            <Route path="web-atelier-projects" element={<AdminWebAtelierProjectsPage />} />
            <Route path="web-atelier-projects/:id" element={<AdminWebAtelierProjectDetailPage />} />
            <Route path="availability" element={<AdminAvailabilityPage />} />
          </Route>
        </Routes>
      </Suspense>
    </AnimatePresence>
  )
}

export default function App() {
  const { initializeTheme } = useThemeStore()

  const [language, setLanguage] = useState<'hr' | 'en'>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('language') === 'en' ? 'en' : 'hr'
    }
    return 'hr'
  })
  const [isCartOpen, setIsCartOpen] = useState(false)
  const cartCount = useCart(s => s.totalQty)
  const webshopEnabled = useLrcWebshop().enabled

  useEffect(() => {
    if (!webshopEnabled) setIsCartOpen(false)
  }, [webshopEnabled])

  // Globalni scroll animacije
  useGlobalScrollAnimations()

  // Initialize theme on app mount
  useEffect(() => {
    initializeTheme()
  }, [initializeTheme])

  useEffect(() => {
    if (typeof window !== 'undefined') {
      document.documentElement.lang = language
      localStorage.setItem('language', language)
    }
  }, [language])

  return (
    <div className="min-h-screen">
      {/* Toast Notifications */}
      <Toaster
        position="top-center"
        toastOptions={{
          duration: 4000,
          style: {
            background: 'rgba(255, 255, 255, 0.95)',
            backdropFilter: 'blur(12px)',
            border: '1px solid rgba(110, 68, 255, 0.2)',
            borderRadius: '1rem',
            boxShadow: '0 8px 32px rgba(110, 68, 255, 0.15)',
            color: 'var(--color-ink)',
            fontFamily: 'Inter, sans-serif',
          },
          success: {
            iconTheme: {
              primary: '#6E44FF',
              secondary: '#fff',
            },
          },
          error: {
            iconTheme: {
              primary: '#ef4444',
              secondary: '#fff',
            },
          },
        }}
      />

      {/* Development warning banner when Supabase is not configured */}
      {/* Banner sakriven jer je fixed i prikazuje se na svim stranicama */}
      {/* {import.meta.env.DEV && !isSupabaseConfigured && (
        <div className="fixed top-0 left-0 right-0 z-50 bg-amber-500 text-white px-4 py-3 text-center text-sm shadow-lg">
          <strong>⚠️ Development Mode:</strong> Supabase not configured. Check .env.local file. Forms will use fallback mode.
        </div>
      )} */}

      <BrowserRouter>
        <CookieBanner language={language} />
        <AdminAuthProvider>
          <AdminAuthCallbackRedirect />
          <AnimatedRoutes
            language={language}
            cartCount={cartCount}
            onLanguageChange={setLanguage}
            onCartClick={() => {
              if (webshopEnabled) setIsCartOpen(true)
            }}
            showCart={webshopEnabled}
          />

          <ErrorBoundary name="CartDrawer">
            <CartDrawer
              isOpen={isCartOpen && webshopEnabled}
              onClose={() => setIsCartOpen(false)}
              language={language}
            />
          </ErrorBoundary>

          {/* Auth Modals */}
          <ErrorBoundary name="LoginModal">
            <LoginModal language={language} />
          </ErrorBoundary>
          <ErrorBoundary name="RegisterModal">
            <RegisterModal language={language} />
          </ErrorBoundary>
        </AdminAuthProvider>
      </BrowserRouter>
    </div>
  )
}
