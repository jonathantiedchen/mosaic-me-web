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
        sans: ['"DM Sans Variable"', 'system-ui', 'sans-serif'],
        serif: ['"DM Serif Display"', 'Georgia', 'serif'],
      },
      // Tracking and leading change with size: large text is tight, small text is open
      fontSize: {
        display: ['clamp(2.75rem, 6.2vw, 4.75rem)', { lineHeight: '0.98', letterSpacing: '-0.022em' }],
        title: ['clamp(1.875rem, 3.6vw, 2.625rem)', { lineHeight: '1.08', letterSpacing: '-0.014em' }],
        heading: ['1.5rem', { lineHeight: '1.2', letterSpacing: '-0.008em' }],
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
