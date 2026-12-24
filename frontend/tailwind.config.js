/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    screens: {
      'xs': '475px',
      'sm': '640px',
      'md': '768px',
      'lg': '1024px',
      'xl': '1280px',
      '2xl': '1536px',
    },
    extend: {
      colors: {
        // Depth is tonal: well (recessed) < bg (page) < surface (panel) < raised (control)
        well: '#13110f',
        bg: '#1c1917',
        surface: '#25211d',
        raised: '#332e29',
        border: 'rgb(245 240 232 / 0.09)', // hairline, only where tone alone cannot separate
        'text-primary': '#f5f0e8',
        'text-subtle': '#d3ccc4',
        'text-secondary': '#b8b0a8',
        'text-muted': '#a39b93', // at least 4.5:1 on every surface, raised included
        accent: '#c4a882',
        'accent-hover': '#d4b892',
        error: '#c0392b',
        'error-light': '#ee8b85',
      },
      fontFamily: {
        // One family for everything; hierarchy comes from size and weight
        sans: ['"Rubik Variable"', 'system-ui', 'sans-serif'],
      },
      // Tracking and leading change with size: large text is tight, small text is open
      fontSize: {
        display: ['clamp(2.5rem, 5.4vw, 4.125rem)', { lineHeight: '1.02', letterSpacing: '-0.03em', fontWeight: '700' }],
        title: ['clamp(1.625rem, 3vw, 2.125rem)', { lineHeight: '1.15', letterSpacing: '-0.02em', fontWeight: '600' }],
        heading: ['1.25rem', { lineHeight: '1.3', letterSpacing: '-0.01em', fontWeight: '600' }],
        lead: ['1.125rem', { lineHeight: '1.55', letterSpacing: '-0.008em' }],
        headline: ['1rem', { lineHeight: '1.4', letterSpacing: '-0.006em' }],
        body: ['0.9375rem', { lineHeight: '1.6' }],
        callout: ['0.875rem', { lineHeight: '1.5' }],
        caption: ['0.8125rem', { lineHeight: '1.5', letterSpacing: '0.004em' }],
        micro: ['0.75rem', { lineHeight: '1.4', letterSpacing: '0.01em' }],
      },
      // Concentric: a control inside a panel, a thumb inside a control
      borderRadius: {
        panel: '18px',
        control: '11px',
        inner: '8px',
      },
    },
  },
  plugins: [],
}
