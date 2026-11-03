import type { NextConfig } from 'next'
import path from 'path'

const nextConfig: NextConfig = {
  // Imagem Docker enxuta: o build gera .next/standalone com só o que o servidor usa.
  output: 'standalone',
  // `pg` tem require opcional de `pg-native`; fica fora do bundle e o tracer copia o pacote inteiro.
  serverExternalPackages: ['pg'],
  devIndicators: false,
  // O Next 16.3 reescreve AGENTS.md/CLAUDE.md a cada `next dev`; o contrato de agentes deste repo é nosso.
  agentRules: false,
  poweredByHeader: false,
  turbopack: {
    root: path.resolve(__dirname),
  },
  // Cabeçalhos de segurança aplicados pela própria aplicação (o proxy reverso pode reforçar).
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            key: 'Permissions-Policy',
            value: [
              'accelerometer=()', 'autoplay=()', 'camera=()', 'display-capture=()',
              'encrypted-media=()', 'geolocation=()', 'gyroscope=()', 'hid=()',
              'idle-detection=()', 'magnetometer=()', 'microphone=()', 'midi=()',
              'payment=()', 'picture-in-picture=()', 'serial=()', 'usb=()',
            ].join(', '),
          },
        ],
      },
    ]
  },
}

export default nextConfig
