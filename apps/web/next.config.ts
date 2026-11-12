import type { NextConfig } from 'next';
const config:NextConfig={
  // Dev only: keep the webpack cache in memory instead of writing hundreds of MB to .next/cache (helps on small disks).
  webpack:(c,{dev})=>{if(dev)c.cache={type:'memory'};return c;}
};
export default config;
