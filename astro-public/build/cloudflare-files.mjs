import { readFile, rm, writeFile } from 'node:fs/promises'

const headers = `# Astro hashed assets
/_astro/*
  Cache-Control: public, max-age=31536000, immutable
  X-Content-Type-Options: nosniff

/icon/*
  Cache-Control: public, max-age=31536000, immutable

/Picture/*
  Cache-Control: public, max-age=31536000, immutable

/flower/*
  Cache-Control: public, max-age=31536000, immutable

/hero/*
  Cache-Control: public, max-age=31536000, immutable

/fonts/*
  Cache-Control: public, max-age=31536000, immutable

/*.html
  Cache-Control: public, max-age=300, s-maxage=3600
  X-Frame-Options: SAMEORIGIN
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin

/*
  X-Frame-Options: SAMEORIGIN
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
`

export function cloudflareFiles() {
  return {
    name: 'myblog-cloudflare-files',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        await writeFile(new URL('_headers', dir), headers, 'utf8')
        logger.info('Generated Cloudflare Pages _headers')

        const redirectsSource = new URL('cloudflare-redirects.txt', dir)
        const redirects = await readFile(redirectsSource, 'utf8')
        await writeFile(new URL('_redirects', dir), redirects, 'utf8')
        await rm(redirectsSource)
        logger.info('Generated Cloudflare Pages _redirects and removed its build source')
      }
    }
  }
}
