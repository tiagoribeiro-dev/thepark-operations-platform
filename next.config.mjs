/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false, // não anunciar que o site corre em Next.js
  // As leads chamavam-se Enquiries
  async redirects() {
    return [{ source: '/crm/enquiries/:path*', destination: '/crm/leads/:path*', permanent: false }]
  },
  async headers() {
    return [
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
