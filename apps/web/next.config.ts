import type { NextConfig } from 'next';
const security=[
 {key:'X-Frame-Options',value:'DENY'},
 {key:'X-Content-Type-Options',value:'nosniff'},
 {key:'Referrer-Policy',value:'strict-origin-when-cross-origin'},
 // the camera is for this site only (client card → Images → Take photo)
 {key:'Permissions-Policy',value:'camera=(self), microphone=(), geolocation=(), payment=()'},
 {key:'Content-Security-Policy',value:"frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'"},
 ...(process.env.NODE_ENV==='production'?[{key:'Strict-Transport-Security',value:'max-age=31536000; includeSubDomains'}]:[])
];
const config:NextConfig={
  poweredByHeader:false,
  devIndicators:false,
  async headers(){return [{source:'/:path*',headers:security}];},
  webpack:(c,{dev})=>{if(dev)c.cache={type:'memory'};return c;}
};
export default config;
