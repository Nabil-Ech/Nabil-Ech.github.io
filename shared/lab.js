// Simplified view of the homelab (github.com/Nabil-Ech/homelab). No secrets here.
// Update it as the lab grows. "wip: true" = designed, still being built (shows a badge).
const SDWAN_A = "#2997ff", SDWAN_B = "#bf5af2", VPN = "#8e8e93";

window.LAB = {
  view: [0, 0, 1500, 690],

  zones: {
    WAN:     { name: "Internet",                   color: "#8e8e93" },
    EDGE:    { name: "HQ firewall",                color: "#ff5428" },
    CORE:    { name: "HQ switching",               color: "#7050ff" },
    USERS:   { name: "HQ · VLAN 10 · Users",       color: "#2f9bff" },
    FINANCE: { name: "HQ · VLAN 20 · Finance",     color: "#ffb020" },
    HR:      { name: "HQ · VLAN 30 · HR",          color: "#ff4fa3" },
    IT:      { name: "HQ · VLAN 40 · IT",          color: "#00c2a8" },
    SERVERS: { name: "HQ · VLAN 200 · Servers",    color: "#9d7bff" },
    DMZ:     { name: "HQ · VLAN 100 · DMZ",        color: "#c6e600" },
    VPN:     { name: "Remote access · 10.0.110.0/24", color: "#8e8e93" },
    LYON:    { name: "Lyon branch · 10.1.0.0/16",  color: "#30d158" },
    LILLE:   { name: "Lille branch · 10.2.0.0/16", color: "#64d2ff" }
  },

  nodes: [
    // ---------- internet
    { id: "INTERNET", label: "Internet", kind: "cloud", x: 750, y: 45, zone: "WAN",
      role: "The outside world: websites, and visitors of Acme's public site.", ip: "—" },
    { id: "ISPA", label: "ISP-A", kind: "router", x: 505, y: 135, zone: "WAN",
      role: "Provider A, the fibre. Every site has one link to it. It peers with ISP-B, like two real providers.",
      ip: "gateways 203.0.0.1 · 203.0.1.1 · 203.0.2.1" },
    { id: "ISPB", label: "ISP-B", kind: "router", x: 995, y: 135, zone: "WAN",
      role: "Provider B, the 4G backup. Every site has one link to it too.",
      ip: "gateways 205.0.0.1 · 205.0.1.1 · 205.0.2.1" },
    { id: "REMOTE1", label: "Remote 1", kind: "laptop", x: 270, y: 135, zone: "VPN",
      role: "An employee at home, on ISP-A. OpenVPN: a client certificate signed by the Acme CA + their AD password.",
      ip: "204.0.0.10 · tunnel 10.0.110.x",
      allow: ["File shares", "Kerberos login (DC)", "DNS"], deny: ["Everything else (split tunnel)"] },
    { id: "REMOTE2", label: "Remote 2", kind: "laptop", x: 1230, y: 135, zone: "VPN",
      role: "An employee at home on the other provider. The VPN crosses ISP-B → ISP-A to reach HQ.",
      ip: "206.0.0.10 · tunnel 10.0.110.x",
      allow: ["File shares", "Kerberos login (DC)", "DNS"], deny: ["Everything else (split tunnel)"] },

    // ---------- headquarters
    { id: "HUB", label: "HQ firewall", kind: "firewall", x: 750, y: 255, zone: "EDGE",
      role: "OPNsense. Gateway of every HQ VLAN, so every flow meets a rule (default deny). VPN server, and the hub of the SD-WAN.",
      ip: "WAN-A 203.0.0.2 · WAN-B 205.0.0.2",
      allow: ["Only what the rules list"], deny: ["Everything else (logged)"],
      config:
`# interfaces
vtnet1  WAN_A    203.0.0.2/24     ISP-A (fibre)
vtnet5  WAN_B    205.0.0.2/24     ISP-B (4G)
lagg0   LACP     vtnet2 + vtnet4  -> SW.CORE Po10
  vlan10  USERS    10.0.10.1/24
  vlan20  FINANCE  10.0.20.1/24
  vlan30  HR       10.0.30.1/24
  vlan40  IT       10.0.40.1/24
  vlan50  PRINTER  10.0.50.1/24
  vlan60  IOT      10.0.60.1/24
  vlan70  GUEST    10.0.70.1/24
  vlan99  MGMT     10.0.99.1/24
  vlan200 SERVERS  10.0.200.1/24
vtnet3  DMZ      10.0.100.1/24    own switch
ovpn1   VPN      10.0.110.1/24    OpenVPN udp/1194

# SD-WAN hub                       (being built)
ipsec1  10.255.1.1/30   Lyon  over ISP-A
ipsec2  10.255.1.5/30   Lyon  over ISP-B
ipsec3  10.255.2.1/30   Lille over ISP-A
ipsec4  10.255.2.5/30   Lille over ISP-B
bgp     AS 65000, announces 10.0.0.0/16

# rules (excerpt, first match wins)
Staff    pass   -> DC      88        Kerberos login
Staff    pass   -> FILES   445       shared drive
Staff    block  -> other staff VLANs
IT       pass   -> servers 22        administration
GUEST    pass   -> internet 80,443   nothing inside
WAN      pass   -> PROXY   80,443    public site (port forward)
WAN      pass   -> self    1194/udp  OpenVPN
VPN      pass   -> DC 88, FILES 445
DMZ      block  -> inside            a breach stays boxed
*        block                       default deny + log
(Staff = USERS, FINANCE, HR, IT)` },
    { id: "CORE", label: "SW.CORE", kind: "switch", x: 750, y: 380, zone: "CORE",
      role: "Arista core switch, layer 2 only. Spanning-tree root. Joins the floors, the servers and the firewall.", ip: "mgmt 10.0.99.2",
      config:
`interface Port-Channel10
   description HQ firewall
   switchport mode trunk
   switchport trunk allowed vlan 10,20,30,40,50,60,70,99,200
interface Ethernet1
   channel-group 10 mode active
   lacp timer fast
interface Ethernet8
   channel-group 10 mode active
   lacp timer fast
spanning-tree mst 0 priority 4096` },
    { id: "DMZSW", label: "SW.DMZ", kind: "switch", x: 1100, y: 370, zone: "DMZ",
      role: "A separate switch on its own firewall port. It never touches the internal switches.", ip: "no management address (no path to MGMT)" },
    { id: "PROXY", label: "Proxy", kind: "server", x: 1040, y: 500, zone: "DMZ",
      role: "HTTPS reverse proxy. The only thing the internet can reach.", ip: "10.0.100.20",
      allow: ["Web server :80"], deny: ["Anything inside"] },
    { id: "WEB", label: "Web server", kind: "server", x: 1170, y: 500, zone: "DMZ",
      role: "Acme's public website. Only reachable through the proxy.", ip: "10.0.100.10",
      deny: ["Anything inside", "Direct access from staff"] },
    { id: "FLOOR1", label: "SW.FLOOR1", kind: "switch", x: 420, y: 500, zone: "CORE",
      role: "Access switch, floor 1: Users, Finance, printer, guests. 2 uplinks to the core (LACP).", ip: "mgmt 10.0.99.3" },
    { id: "FLOOR2", label: "SW.FLOOR2", kind: "switch", x: 640, y: 500, zone: "CORE",
      role: "Access switch, floor 2: HR, IT, camera. 2 uplinks to the core (LACP).", ip: "mgmt 10.0.99.4" },
    { id: "SRVSW", label: "SW.SERVERS", kind: "switch", x: 870, y: 500, zone: "SERVERS",
      role: "Server switch. 2 uplinks to the core (LACP).", ip: "mgmt 10.0.99.5" },
    { id: "USERS", label: "Users PC", kind: "pc", x: 360, y: 625, zone: "USERS",
      role: "Any employee.", ip: "DHCP 10.0.10.x",
      allow: ["Shared drive, intranet", "Kerberos login", "Printer", "Internet"], deny: ["Finance, HR, IT", "Server SSH", "Firewall admin"] },
    { id: "FIN", label: "Finance PC", kind: "pc", x: 480, y: 625, zone: "FINANCE",
      role: "Accounting.", ip: "DHCP 10.0.20.x",
      allow: ["Finance share (AD group)", "Shared drive", "Internet"], deny: ["Users, HR, IT", "Server SSH"] },
    { id: "HR", label: "HR PC", kind: "pc", x: 590, y: 625, zone: "HR",
      role: "Human resources.", ip: "DHCP 10.0.30.x",
      allow: ["HR share (AD group)", "Shared drive", "Internet"], deny: ["Users, Finance, IT", "Server SSH"] },
    { id: "IT", label: "IT PC", kind: "pc", x: 700, y: 625, zone: "IT",
      role: "Admins. The only ones allowed to manage servers and network gear.", ip: "DHCP 10.0.40.x",
      allow: ["SSH to servers", "Firewall GUI, switch SSH", "Printer, camera admin pages"], deny: ["Other staff VLANs"] },
    { id: "DC", label: "DC (AD)", kind: "server", x: 815, y: 625, zone: "SERVERS",
      role: "Samba Active Directory (ad.acme.lab): Kerberos logins, DNS for the domain, LDAPS for VPN passwords.", ip: "10.0.200.12",
      allow: ["Kerberos 88 from staff, VPN, branches", "LDAPS 636 from the firewall only"], deny: ["Guests, DMZ", "Starting connections inside"] },
    { id: "FILES", label: "File server", kind: "server", x: 935, y: 625, zone: "SERVERS",
      role: "One share per department. Who opens what comes from AD groups.", ip: "10.0.200.10",
      allow: ["SMB 445 from staff, VPN, branches"], deny: ["Another department's share"] },

    // ---------- Lyon branch
    { id: "LYFW", label: "Lyon FW", kind: "firewall", x: 110, y: 255, zone: "LYON", wip: true,
      role: "OPNsense. Two ISPs, one IPsec tunnel to HQ over each, BGP, and link monitoring to pick the best one.",
      ip: "WAN-A 203.0.1.2 · WAN-B 205.0.1.2",
      allow: ["Users → HQ servers, through the tunnels", "Users, guests → internet, locally"], deny: ["Guests → anything internal"],
      config:
`# interfaces
vtnet1  WAN_A   203.0.1.2/24   gw 203.0.1.1 (ISP-A)
vtnet2  WAN_B   205.0.1.2/24   gw 205.0.1.1 (ISP-B)
lagg0   LACP    vtnet3 + vtnet4 -> Lyon SW Po10
  vlan10  USERS  10.1.10.1/24   DHCP
  vlan70  GUEST  10.1.70.1/24   DHCP
  vlan99  MGMT   10.1.99.1/24

# SD-WAN
ipsec1  10.255.1.2/30  -> HQ over ISP-A  (preferred)
ipsec2  10.255.1.6/30  -> HQ over ISP-B
bgp     AS 65001, neighbours 10.255.1.1 + .5
        announces 10.1.0.0/16
monitor each tunnel pinged: delay, loss
        gateway group: ipsec1 first, ipsec2 if it fails

# rules
USERS   pass   -> 10.0.200.0/24 (HQ servers)
USERS   pass   -> internet (local, best ISP)
GUEST   pass   -> internet
GUEST   block  -> 10.0.0.0/8
*       block` },
    { id: "LYSW", label: "Lyon SW", kind: "switch", x: 110, y: 500, zone: "LYON", wip: true,
      role: "Branch switch. 2 cables to the firewall (LACP), one port per device.", ip: "mgmt 10.1.99.2",
      config:
`interface Port-Channel10
   description Lyon FW
   switchport mode trunk
   switchport trunk allowed vlan 10,70,99
interface Ethernet1-2
   channel-group 10 mode active
   lacp timer fast
interface Ethernet3
   switchport access vlan 10
interface Ethernet4
   switchport access vlan 70` },
    { id: "LYUSER", label: "User PC", kind: "pc", x: 55, y: 625, zone: "LYON", wip: true,
      role: "A Lyon employee.", ip: "DHCP 10.1.10.x",
      allow: ["HQ file server, DC (tunnels)", "Internet"], deny: ["Lyon guests"] },
    { id: "LYGUEST", label: "Guest PC", kind: "pc", x: 165, y: 625, zone: "LYON", wip: true,
      role: "A visitor on the guest network.", ip: "DHCP 10.1.70.x",
      allow: ["Internet"], deny: ["Every 10.x network"] },

    // ---------- Lille branch
    { id: "LIFW", label: "Lille FW", kind: "firewall", x: 1390, y: 255, zone: "LILLE", wip: true,
      role: "OPNsense. Same design as Lyon: two ISPs, two tunnels to HQ, BGP, link monitoring.",
      ip: "WAN-A 203.0.2.2 · WAN-B 205.0.2.2",
      allow: ["Users → HQ servers, through the tunnels", "Users, guests → internet, locally"], deny: ["Guests → anything internal"],
      config:
`# interfaces
vtnet1  WAN_A   203.0.2.2/24   gw 203.0.2.1 (ISP-A)
vtnet2  WAN_B   205.0.2.2/24   gw 205.0.2.1 (ISP-B)
lagg0   LACP    vtnet3 + vtnet4 -> Lille SW Po10
  vlan10  USERS  10.2.10.1/24   DHCP
  vlan70  GUEST  10.2.70.1/24   DHCP
  vlan99  MGMT   10.2.99.1/24

# SD-WAN
ipsec1  10.255.2.2/30  -> HQ over ISP-A  (preferred)
ipsec2  10.255.2.6/30  -> HQ over ISP-B
bgp     AS 65002, neighbours 10.255.2.1 + .5
        announces 10.2.0.0/16
monitor each tunnel pinged: delay, loss
        gateway group: ipsec1 first, ipsec2 if it fails` },
    { id: "LISW", label: "Lille SW", kind: "switch", x: 1390, y: 500, zone: "LILLE", wip: true,
      role: "Branch switch. 2 cables to the firewall (LACP), one port per device.", ip: "mgmt 10.2.99.2" },
    { id: "LIUSER", label: "User PC", kind: "pc", x: 1335, y: 625, zone: "LILLE", wip: true,
      role: "A Lille employee.", ip: "DHCP 10.2.10.x",
      allow: ["HQ file server, DC (tunnels)", "Internet"], deny: ["Lille guests"] },
    { id: "LIGUEST", label: "Guest PC", kind: "pc", x: 1445, y: 625, zone: "LILLE", wip: true,
      role: "A visitor on the guest network.", ip: "DHCP 10.2.70.x",
      allow: ["Internet"], deny: ["Every 10.x network"] }
  ],

  links: [
    // internet
    { id: "l-ispa", a: "ISPA", b: "INTERNET", label: "ISP-A ⇄ ISP-B peering (through the internet)" },
    { id: "l-ispb", a: "ISPB", b: "INTERNET", label: "ISP-A ⇄ ISP-B peering (through the internet)" },
    { id: "l-r1", a: "REMOTE1", b: "ISPA", label: "home internet (ISP-A)" },
    { id: "l-r2", a: "REMOTE2", b: "ISPB", label: "home internet (ISP-B)" },
    { id: "l-hub-a", a: "HUB", b: "ISPA", label: "HQ fibre (ISP-A)" },
    { id: "l-hub-b", a: "HUB", b: "ISPB", label: "HQ 4G (ISP-B)" },
    { id: "l-ly-a", a: "LYFW", b: "ISPA", label: "Lyon fibre (ISP-A)" },
    { id: "l-ly-b", a: "LYFW", b: "ISPB", label: "Lyon 4G (ISP-B)" },
    { id: "l-li-a", a: "LIFW", b: "ISPA", label: "Lille fibre (ISP-A)" },
    { id: "l-li-b", a: "LIFW", b: "ISPB", label: "Lille 4G (ISP-B)" },
    // SD-WAN: 2 tunnels per branch, one per ISP; member 0 is preferred
    { id: "t-ly-a", a: "LYFW", b: "HUB", tunnel: true, member: 0, color: SDWAN_A, label: "IPsec Lyon–HQ over ISP-A",
      note: "10.255.1.0/30 · preferred", over: ["l-ly-a", "l-hub-a", "ISPA"] },
    { id: "t-ly-b", a: "LYFW", b: "HUB", tunnel: true, member: 1, color: SDWAN_B, label: "IPsec Lyon–HQ over ISP-B",
      note: "10.255.1.4/30 · backup", over: ["l-ly-b", "l-hub-b", "ISPB"] },
    { id: "t-li-a", a: "HUB", b: "LIFW", tunnel: true, member: 0, color: SDWAN_A, label: "IPsec Lille–HQ over ISP-A",
      note: "10.255.2.0/30 · preferred", over: ["l-li-a", "l-hub-a", "ISPA"] },
    { id: "t-li-b", a: "HUB", b: "LIFW", tunnel: true, member: 1, color: SDWAN_B, label: "IPsec Lille–HQ over ISP-B",
      note: "10.255.2.4/30 · backup", over: ["l-li-b", "l-hub-b", "ISPB"] },
    // remote access VPN
    { id: "t-vpn1", a: "REMOTE1", b: "HUB", tunnel: true, color: VPN, label: "OpenVPN Remote 1",
      note: "remote access · certificate + AD password", over: ["l-r1", "l-hub-a", "ISPA"] },
    { id: "t-vpn2", a: "REMOTE2", b: "HUB", tunnel: true, color: VPN, label: "OpenVPN Remote 2",
      note: "remote access · crosses ISP-B → ISP-A → HQ", over: ["l-r2", "l-ispb", "l-ispa", "l-hub-a", "ISPA", "ISPB", "INTERNET"] },
    // HQ
    { id: "l-fw1", a: "HUB", b: "CORE", lag: "Po10", member: 0 },
    { id: "l-fw2", a: "HUB", b: "CORE", lag: "Po10", member: 1 },
    { id: "l-dmz", a: "HUB", b: "DMZSW", label: "DMZ port (own cable)" },
    { id: "l-proxy", a: "DMZSW", b: "PROXY" },
    { id: "l-web", a: "DMZSW", b: "WEB" },
    { id: "l-f1a", a: "CORE", b: "FLOOR1", lag: "Po1", member: 0 },
    { id: "l-f1b", a: "CORE", b: "FLOOR1", lag: "Po1", member: 1 },
    { id: "l-f2a", a: "CORE", b: "FLOOR2", lag: "Po2", member: 0 },
    { id: "l-f2b", a: "CORE", b: "FLOOR2", lag: "Po2", member: 1 },
    { id: "l-s1", a: "CORE", b: "SRVSW", lag: "Po3", member: 0 },
    { id: "l-s2", a: "CORE", b: "SRVSW", lag: "Po3", member: 1 },
    { id: "l-users", a: "FLOOR1", b: "USERS" },
    { id: "l-fin", a: "FLOOR1", b: "FIN" },
    { id: "l-hr", a: "FLOOR2", b: "HR" },
    { id: "l-it", a: "FLOOR2", b: "IT" },
    { id: "l-dc", a: "SRVSW", b: "DC" },
    { id: "l-files", a: "SRVSW", b: "FILES" },
    // Lyon
    { id: "l-ly1", a: "LYFW", b: "LYSW", lag: "Lyon Po10", member: 0 },
    { id: "l-ly2", a: "LYFW", b: "LYSW", lag: "Lyon Po10", member: 1 },
    { id: "l-lyu", a: "LYSW", b: "LYUSER" },
    { id: "l-lyg", a: "LYSW", b: "LYGUEST" },
    // Lille
    { id: "l-li1", a: "LIFW", b: "LISW", lag: "Lille Po10", member: 0 },
    { id: "l-li2", a: "LIFW", b: "LISW", lag: "Lille Po10", member: 1 },
    { id: "l-liu", a: "LISW", b: "LIUSER" },
    { id: "l-lig", a: "LISW", b: "LIGUEST" }
  ],

  // packet walks: each hop can carry a caption; "block" = where it gets dropped
  scenarios: [
    // ----- inside HQ
    { id: "hr-share", group: "Inside HQ", title: "HR opens the HR share",
      path: ["HR", "FLOOR2", "CORE", "HUB", "CORE", "SRVSW", "FILES"],
      captions: { FLOOR2: "Tagged VLAN 30, up the LACP uplink", HUB: "Rule: HR → file server :445 — PASS", FILES: "AD: member of HR → share opened" } },
    { id: "users-fin", group: "Inside HQ", title: "A user pokes at Finance",
      path: ["USERS", "FLOOR1", "CORE", "HUB"], block: "HUB",
      captions: { HUB: "Rule: USERS → FINANCE — BLOCK. Staff VLANs can't see each other." } },
    { id: "web", group: "Inside HQ", title: "A visitor opens the website",
      path: ["INTERNET", "ISPA", "HUB", "DMZSW", "PROXY", "DMZSW", "WEB"],
      captions: { HUB: "Port forward 443 → proxy — PASS", PROXY: "TLS ends here", WEB: "Page served" } },
    { id: "vpn", group: "Inside HQ", title: "A remote worker logs in (VPN)",
      path: ["REMOTE1", "ISPA", "HUB", "CORE", "SRVSW", "DC"],
      captions: { HUB: "Client certificate OK + AD password checked over LDAPS", DC: "Kerberos ticket issued" } },
    { id: "hacked", group: "Inside HQ", title: "The hacked web server tries the LAN",
      path: ["WEB", "DMZSW", "HUB"], block: "HUB",
      captions: { HUB: "Rule: DMZ → inside — BLOCK. The breach stays in the DMZ." } },
    // ----- between sites (SD-WAN)
    { id: "ly-files", group: "Between sites", title: "Lyon opens an HQ file share",
      path: ["LYUSER", "LYSW", "LYFW", "HUB", "CORE", "SRVSW", "FILES"],
      captions: { LYFW: "BGP: 10.0.0.0/16 is at HQ → IPsec tunnel over ISP-A, the best link", HUB: "Decrypted. Rule: Lyon users → file server :445 — PASS", FILES: "Shared drive opened from Lyon" } },
    { id: "ly-li", group: "Between sites", title: "Lyon reaches Lille (through HQ)",
      path: ["LYUSER", "LYSW", "LYFW", "HUB", "LIFW", "LISW", "LIUSER"],
      captions: { LYFW: "BGP: 10.2.0.0/16 is reachable through HQ", HUB: "Hub and spoke: HQ passes it from one tunnel to the other", LIUSER: "Lyon reached Lille" } },
    { id: "ly-fail", group: "Between sites", title: "Lyon's fibre fails mid-day",
      intro: "✕ Lyon's ISP-A link is cut — its ISP-A tunnel goes down",
      cut: ["l-ly-a"],
      path: ["LYUSER", "LYSW", "LYFW", "HUB", "CORE", "SRVSW", "FILES"],
      captions: { HUB: "Same rules, same route (BGP), other tunnel", FILES: "Still working. Nobody in Lyon noticed." } },
    { id: "li-web", group: "Between sites", title: "Lille browses the web",
      path: ["LIUSER", "LISW", "LIFW", ["ISPA", "ISPB"], "INTERNET"],
      captions: { LIFW: "Internet goes out locally, over the best ISP — not through HQ", INTERNET: "Page loaded" } },
    { id: "ly-guest", group: "Between sites", title: "A Lyon guest tries HQ servers",
      path: ["LYGUEST", "LYSW", "LYFW"], block: "LYFW",
      captions: { LYFW: "Rule: GUEST → 10.0.0.0/8 — BLOCK. Guests only get the internet." } }
  ]
};
