import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: '*', allow: '/', disallow: ['/admin', '/account', '/api/', '/boards/inquiries', '/boards/group-applications'] },
      // Search indexing and user-requested retrieval are allowed.
      { userAgent: ['OAI-SearchBot', 'ChatGPT-User', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User'], allow: '/', disallow: ['/admin', '/account', '/api/', '/boards/inquiries', '/boards/group-applications'] },
      // Exclude model-training crawlers without blocking search crawlers.
      { userAgent: ['GPTBot', 'ClaudeBot', 'Google-Extended', 'CCBot', 'Bytespider', 'Meta-ExternalAgent', 'Applebot-Extended', 'anthropic-ai', 'Claude-Web'], disallow: '/' },
    ],
    sitemap: 'https://www.harinarts.com/sitemap.xml',
    host: 'https://www.harinarts.com',
  };
}
