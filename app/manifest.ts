import type { MetadataRoute } from 'next'
export default function manifest(): MetadataRoute.Manifest {
  return { name: 'Shorshe Kitchen', short_name: 'Shorshe', start_url: '/admin/login', display: 'standalone', background_color: '#fbf3ea', theme_color: '#9e3b20',
    icons: [192, 512].map((n) => ({ src: `/icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png' })) }
}
