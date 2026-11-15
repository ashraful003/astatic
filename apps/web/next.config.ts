import type { NextConfig } from 'next';
// Browser protections for the web app (the API has its own, via helmet).
const security=[
 {key:'X-Frame-Options',value:'DENY'},                       // nobody can put the app in a hidden frame (clickjacking)
 {key:'X-Content-Type-Options',value:'nosniff'},
 {key:'Referrer-Policy',value:'strict-origin-when-cross-origin'},
 {key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=(), payment=()'},
 {key:'Content-Security-Policy',value:"frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'"},
 ...(process.env.NODE_ENV==='production'?[{key:'Strict-Transport-Security',value:'max-age=31536000; includeSubDomains'}]:[])
];
const config:NextConfig={
  poweredByHeader:false,
  async headers(){return [{source:'/:path*',headers:security}];},
  // Dev only: keep the webpack cache in memory instead of writing hundreds of MB to .next/cache (helps on small disks).
  webpack:(c,{dev})=>{if(dev)c.cache={type:'memory'};return c;}
};
export default config;
