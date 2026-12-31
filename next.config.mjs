/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false, // não anunciar que o site corre em Next.js
  experimental: { instrumentationHook: true }, // liga o src/instrumentation.ts (os erros na página Segurança)
  images: { unoptimized: true }, // só o logótipo (9 KB) usa next/image: fica guardado no aparelho em vez de ser pedido em cada página
  // As leads chamavam-se Enquiries
  async redirects() {
    return [{ source: '/crm/enquiries/:path*', destination: '/crm/leads/:path*', permanent: false }]
  },
  async headers() {
    return [
      // As imagens da pasta public ficam um dia no aparelho
      { source: '/:imagem(the-park-logo\\.png|manual/.+|email/.+)', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400' }] },
      // Na entrada, o Chrome diz o modelo do aparelho e a versão do sistema (página Segurança). Não se pede aos clientes
      { source: '/:p(seguranca)?', headers: [{ key: 'Accept-CH', value: 'Sec-CH-UA-Model, Sec-CH-UA-Platform-Version' }] },
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' }, // ninguém mete o portal dentro de um iframe
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
        ],
      },
    ]
  },
};

export default nextConfig;
