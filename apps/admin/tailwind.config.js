/** @type {import('tailwindcss').Config} */
export default {
  presets: [require('../../packages/design-system/tailwind.preset.cjs')],
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
    '../../packages/design-system/src/**/*.{js,ts,jsx,tsx}',
  ],
};
