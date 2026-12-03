import type { NextConfig } from 'next';
const config: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  outputFileTracingExcludes: {
    '*': ['./.local/**', './test-results/**', './playwright-report/**', './tmp/**', './.env*'],
  },
  serverExternalPackages: ['node:sqlite', 'sharp'],
  // Aydınlatma metni çalışma anında dosyadan okunur (PRIVACY_NOTICE_PATH); dağıtım paketine girmesi için açıkça eklenir.
  outputFileTracingIncludes: {
    '/masak-form': ['./legal/*'],
    '/masak-form/privacy': ['./legal/*'],
    '/api/masak/*': ['./legal/*'],
    '/api/masak/auth/[...path]': ['./legal/*'],
    '/api/masak/admin/[...path]': ['./assets/fonts/*', './public/brand/*', './legal/*'],
  },
  // Tek asıl adres: eski Vercel adresi ve www'suz alan adı kalıcı olarak www.alverakuyumculuk.com'a yönlenir
  // (arama motorları aynı içeriği üç adreste kopya saymasın).
  async redirects() {
    return [
      { source: '/:path*', has: [{ type: 'host', value: 'alverakuyumculuk.com' }], destination: 'https://www.alverakuyumculuk.com/:path*', permanent: true },
      { source: '/:path*', has: [{ type: 'host', value: 'alvera-ashy.vercel.app' }], destination: 'https://www.alverakuyumculuk.com/:path*', permanent: true },
      { source: '/kategori.html', destination: '/', permanent: true },
    ];
  },
  async rewrites() { return { beforeFiles: [{ source: '/', destination: '/index.html' }, { source: '/admin', destination: '/admin.html' }, { source: '/kategori/:k', destination: '/api/sayfa?tur=kategori&k=:k' }, { source: '/kategori/:k/:alt', destination: '/api/sayfa?tur=kategori&k=:k&alt=:alt' }, { source: '/urun/:u', destination: '/api/sayfa?tur=urun&u=:u' }, { source: '/:f(altin-fiyatlari|gram-altin-fiyati|ceyrek-altin-fiyati|yarim-altin-fiyati|tam-altin-fiyati|ata-altin-fiyati|has-altin-fiyati|22-ayar-bilezik-fiyati)', destination: '/api/sayfa?tur=fiyat&f=:f' }, { source: '/sitemap.xml', destination: '/api/sitemap' }], afterFiles: [], fallback: [] }; },
  async headers() {
    return [
      {
        source: '/masak-form/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          {
            key: 'Content-Security-Policy',
            value: `default-src 'self'; script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === 'production' ? '' : " 'unsafe-eval'"} https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self' https://*.supabase.co https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`,
          },
        ],
      },
    ];
  },
};
export default config;
