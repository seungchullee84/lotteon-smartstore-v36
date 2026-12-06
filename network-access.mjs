import os from 'node:os';

const PRIVATE_IPV4_RE=/^(?:127\.\d{1,3}\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3})$/;
const VIRTUAL_IFACE_RE=/vethernet|wsl|hyper-v|docker|virtualbox|vmware|loopback|isatap|teredo/i;

export function isTailscaleIp(ip){
  return /^100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}$/.test(String(ip||'').trim());
}

export function isAllowedHostName(hostname){
  const host=String(hostname||'').trim().toLowerCase().replace(/^\[|\]$/g,'');
  if(!host)return false;
  if(host==='localhost'||host==='::1')return true;
  if(host.endsWith('.ts.net')||host.endsWith('.local'))return true;
  return PRIVATE_IPV4_RE.test(host);
}

export function parseHostHeader(hostHeader){
  const raw=String(hostHeader||'').trim();
  if(!raw)return null;
  try{
    const parsed=new URL('http://'+raw);
    return {hostname:parsed.hostname,port:parsed.port?Number(parsed.port):80,host:parsed.host};
  }catch{
    return null;
  }
}

export function isAllowedRequestHost(hostHeader,expectedPort){
  const parsed=parseHostHeader(hostHeader);
  if(!parsed)return false;
  // Tailscale Serve(HTTPS 리버스 프록시)로 들어오는 *.ts.net 호스트는 외부 프록시 포트(443/8444 등)가 다를 수 있음
  if(parsed.hostname.endsWith('.ts.net'))return true;
  if(Number(expectedPort)&&parsed.port!==Number(expectedPort))return false;
  return isAllowedHostName(parsed.hostname);
}

export function isAllowedPostOrigin(originHeader,hostHeader){
  if(!originHeader)return true;
  try{
    const origin=new URL(originHeader);
    if(!['http:','https:'].includes(origin.protocol))return false;
    const reqHost=String(hostHeader||'').trim().toLowerCase();
    if(origin.host.toLowerCase()===reqHost)return true;
    // Tailscale Serve가 Host를 127.0.0.1로 전달하고 Origin이 *.ts.net인 경우 허용
    if(origin.hostname.toLowerCase().endsWith('.ts.net')&&isAllowedHostName(parseHostHeader(reqHost)?.hostname))return true;
    return false;
  }catch{
    return false;
  }
}

export function detectNetworkEndpoints(port){
  const ifaces=os.networkInterfaces();
  const list=[];
  for(const [name,entries] of Object.entries(ifaces)){
    if(!entries||VIRTUAL_IFACE_RE.test(name))continue;
    for(const entry of entries){
      if(entry.family!=='IPv4'||entry.internal)continue;
      const tailscale=isTailscaleIp(entry.address)||/tailscale/i.test(name);
      if(!PRIVATE_IPV4_RE.test(entry.address))continue;
      list.push({
        name,
        ip:entry.address,
        type:tailscale?'tailscale':'lan',
        label:tailscale?'Tailscale (외부/모바일)':'Wi-Fi / 내부망',
        url:`http://${entry.address}:${port}`,
      });
    }
  }
  list.sort((a,b)=>(a.type==='tailscale'?0:1)-(b.type==='tailscale'?0:1));
  return {
    port,
    localUrl:`http://127.0.0.1:${port}`,
    primaryMobileUrl:list[0]?.url||`http://127.0.0.1:${port}`,
    endpoints:list,
  };
}
