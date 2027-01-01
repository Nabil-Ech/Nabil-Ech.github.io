// Simplified view of the homelab (github.com/Nabil-Ech/homelab). No secrets here.
// Update it as the lab grows.
window.LAB = {
  zones: {
    WAN:     { name: "Internet",        color: "#8d8a86" },
    EDGE:    { name: "Firewall",        color: "#ff5428" },
    CORE:    { name: "Core",            color: "#7050ff" },
    STAFF:   { name: "VLAN 10 · Staff",   color: "#2f9bff" },
    HR:      { name: "VLAN 20 · HR",      color: "#ff4fa3" },
    FINANCE: { name: "VLAN 30 · Finance", color: "#ffb020" },
    IT:      { name: "VLAN 40 · IT",      color: "#00c2a8" },
    SERVERS: { name: "VLAN 200 · Servers",color: "#9d7bff" },
    DMZ:     { name: "DMZ",               color: "#c6e600" },
    VPN:     { name: "VPN 10.8.0.0/24",   color: "#8d8a86" }
  },

  nodes: [
    { id: "INTERNET", label: "Internet", kind: "cloud", x: 550, y: 45, zone: "WAN",
      role: "The outside world.", ip: "—" },
    { id: "REMOTE", label: "Remote laptop", kind: "laptop", x: 900, y: 45, zone: "VPN",
      role: "An employee working from home over OpenVPN.", ip: "10.8.0.6 (tunnel)",
      allow: ["Firewall VPN port", "DC (login)", "File shares"], deny: ["Everything else"] },
    { id: "FIREWALL", label: "Firewall", kind: "firewall", x: 550, y: 160, zone: "EDGE",
      role: "OPNsense. Routes between every VLAN, so every flow meets a rule. Default deny.",
      ip: "one gateway per VLAN (x.x.x.1)",
      allow: ["Only what the rules list"], deny: ["Everything else (default deny)"],
      config:
`# interfaces
lagg0  LACP  vtnet2 + vtnet4   -> SW.CORE Po10 (2 cables)
  vlan10  STAFF     10.0.10.1/24
  vlan20  HR        10.0.20.1/24
  vlan30  FINANCE   10.0.30.1/24
  vlan40  IT        10.0.40.1/24
  vlan200 SERVERS   10.0.200.1/24
vtnet3  DMZ         172.16.0.1/24
ovpn1   VPN         10.8.0.1/24

# rules  (first match wins)
STAFF    pass   -> DC      53,88,389,445   logins + DNS
STAFF    pass   -> FILES   445             shared drive
STAFF    block  -> HR, FINANCE, IT         no peeking
HR       pass   -> FILES   445             HR share
IT       pass   -> any     22,443          admin
WAN      pass   -> PROXY   443             public website (NAT)
WAN      pass   -> self    1194/udp        OpenVPN
VPN      pass   -> DC, FILES               remote staff (AD login)
DMZ      block  -> LAN                     hacked web server stays boxed
*        block                             default deny` },
    { id: "CORE", label: "SW.CORE", kind: "switch", x: 550, y: 290, zone: "CORE",
      role: "Arista core switch. Joins the floors, the servers and the firewall.", ip: "mgmt 10.0.99.2",
      config:
`interface Port-Channel10
   description FIREWALL
   switchport mode trunk
   switchport trunk allowed vlan 10,20,30,40,200
interface Ethernet1
   channel-group 10 mode active
   lacp timer fast
interface Ethernet8
   channel-group 10 mode active
   lacp timer fast` },
    { id: "DMZSW", label: "SW.DMZ", kind: "switch", x: 930, y: 270, zone: "DMZ",
      role: "Separate switch for public servers. Never touches the LAN.", ip: "—" },
    { id: "PROXY", label: "Proxy", kind: "server", x: 860, y: 390, zone: "DMZ",
      role: "HTTPS reverse proxy. The only thing the Internet can reach.", ip: "172.16.0.10",
      allow: ["WEB:80"], deny: ["LAN"] },
    { id: "WEB", label: "Web server", kind: "server", x: 1000, y: 390, zone: "DMZ",
      role: "Public website behind the proxy.", ip: "172.16.0.20",
      allow: ["Nothing outbound"], deny: ["LAN", "Internet"] },
    { id: "FLOOR1", label: "SW.FLOOR1", kind: "switch", x: 150, y: 410, zone: "CORE",
      role: "Access switch, floor 1. 2 uplinks to the core (LACP).", ip: "mgmt 10.0.99.11" },
    { id: "FLOOR2", label: "SW.FLOOR2", kind: "switch", x: 390, y: 410, zone: "CORE",
      role: "Access switch, floor 2. 2 uplinks to the core (LACP).", ip: "mgmt 10.0.99.12" },
    { id: "SRVSW", label: "SW.SERVERS", kind: "switch", x: 680, y: 410, zone: "SERVERS",
      role: "Server switch.", ip: "mgmt 10.0.99.20" },
    { id: "STAFF", label: "Staff PC", kind: "pc", x: 90, y: 540, zone: "STAFF",
      role: "Any employee.", ip: "DHCP 10.0.10.x",
      allow: ["DC (login, DNS)", "Shared drive", "Internet"], deny: ["HR", "Finance", "IT"] },
    { id: "HR", label: "HR PC", kind: "pc", x: 210, y: 540, zone: "HR",
      role: "Human resources.", ip: "DHCP 10.0.20.x",
      allow: ["DC", "HR share", "Internet"], deny: ["Finance", "IT", "Staff"] },
    { id: "FIN", label: "Finance PC", kind: "pc", x: 330, y: 540, zone: "FINANCE",
      role: "Accounting.", ip: "DHCP 10.0.30.x",
      allow: ["DC", "Finance share", "Internet"], deny: ["HR", "IT", "Staff"] },
    { id: "IT", label: "IT PC", kind: "pc", x: 450, y: 540, zone: "IT",
      role: "Admins. The only ones allowed to manage devices.", ip: "DHCP 10.0.40.x",
      allow: ["Everything on 22/443"], deny: ["—"] },
    { id: "DC", label: "Domain ctrl", kind: "server", x: 620, y: 540, zone: "SERVERS",
      role: "Samba Active Directory: logins (Kerberos), LDAPS, DNS.", ip: "10.0.200.10",
      allow: ["Answers every VLAN on 53/88/389/445"], deny: ["DMZ"] },
    { id: "FILES", label: "File server", kind: "server", x: 740, y: 540, zone: "SERVERS",
      role: "One share per department, rights from AD groups.", ip: "10.0.200.20",
      allow: ["Shares per AD group"], deny: ["DMZ"] }
  ],

  links: [
    { id: "l-inet", a: "INTERNET", b: "FIREWALL" },
    { id: "l-remote", a: "REMOTE", b: "INTERNET" },
    { id: "l-vpn", a: "REMOTE", b: "FIREWALL", tunnel: true, label: "OpenVPN tunnel" },
    { id: "l-fw1", a: "FIREWALL", b: "CORE", lag: "Po10", member: 0 },
    { id: "l-fw2", a: "FIREWALL", b: "CORE", lag: "Po10", member: 1 },
    { id: "l-dmz", a: "FIREWALL", b: "DMZSW" },
    { id: "l-proxy", a: "DMZSW", b: "PROXY" },
    { id: "l-web", a: "DMZSW", b: "WEB" },
    { id: "l-f1a", a: "CORE", b: "FLOOR1", lag: "Po11", member: 0 },
    { id: "l-f1b", a: "CORE", b: "FLOOR1", lag: "Po11", member: 1 },
    { id: "l-f2a", a: "CORE", b: "FLOOR2", lag: "Po12", member: 0 },
    { id: "l-f2b", a: "CORE", b: "FLOOR2", lag: "Po12", member: 1 },
    { id: "l-srv", a: "CORE", b: "SRVSW" },
    { id: "l-staff", a: "FLOOR1", b: "STAFF" },
    { id: "l-hr", a: "FLOOR1", b: "HR" },
    { id: "l-fin", a: "FLOOR2", b: "FIN" },
    { id: "l-it", a: "FLOOR2", b: "IT" },
    { id: "l-dc", a: "SRVSW", b: "DC" },
    { id: "l-files", a: "SRVSW", b: "FILES" }
  ],

  // packet walks: each hop can carry a caption; "verdict" on the firewall decides pass/block
  scenarios: [
    { id: "hr-share", title: "HR opens the HR share",
      path: ["HR", "FLOOR1", "CORE", "FIREWALL", "CORE", "SRVSW", "FILES"],
      captions: { FLOOR1: "Tagged VLAN 20, up the LACP uplink", FIREWALL: "Rule: HR → FILES:445 — PASS", FILES: "AD says: member of HR → access granted" } },
    { id: "staff-fin", title: "Staff PC pokes at Finance",
      path: ["STAFF", "FLOOR1", "CORE", "FIREWALL"], block: "FIREWALL",
      captions: { FIREWALL: "Rule: STAFF → FINANCE — BLOCK" } },
    { id: "web", title: "Visitor opens the website",
      path: ["INTERNET", "FIREWALL", "DMZSW", "PROXY", "DMZSW", "WEB"],
      captions: { FIREWALL: "NAT 443 → proxy, rule PASS", PROXY: "TLS ends here", WEB: "Page served" } },
    { id: "vpn", title: "Remote worker logs in (VPN)",
      path: ["REMOTE", "INTERNET", "FIREWALL", "CORE", "SRVSW", "DC"],
      captions: { FIREWALL: "TLS cert OK + AD password checked over LDAPS", DC: "Kerberos ticket issued" } },
    { id: "hacked", title: "Hacked web server tries the LAN",
      path: ["WEB", "DMZSW", "FIREWALL"], block: "FIREWALL",
      captions: { FIREWALL: "Rule: DMZ → LAN — BLOCK. Breach contained." } }
  ]
};
