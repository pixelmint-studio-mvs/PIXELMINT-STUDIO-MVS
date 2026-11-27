import next from 'eslint-config-next/core-web-vitals';
export default [...next, { ignores: ['out/**', '.next/**', 'next-env.d.ts', 'worker/**', 'console/**'] }];
