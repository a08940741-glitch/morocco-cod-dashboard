export const dashboardHtml = String.raw`<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f3f7fd">
  <link rel="manifest" href="/manifest.webmanifest">
  <link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192.png">
  <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-title" content="Morocco COD">
  <meta name="apple-mobile-web-app-status-bar-style" content="default">
  <title>Morocco COD — لوحة الإدارة</title>
  <style>
    #offline-banner{position:fixed;inset:0 0 auto 0;z-index:60;padding:8px 16px;text-align:center;background:#b3443e;color:#fff;font-weight:700;font-size:14px}
    #ios-install-hint{position:fixed;inset:auto 12px 12px 12px;z-index:60;padding:14px 16px;border-radius:14px;background:#132544;color:#fff;box-shadow:var(--shadow);font-size:14px;line-height:1.7}
    #ios-install-hint button{margin-inline-start:8px;border:0;border-radius:8px;padding:4px 10px;background:#fff;color:#132544;font-weight:700}
    :root{font-family:"Segoe UI",Tahoma,Arial,sans-serif;color:#172b4d;background:#f3f7fd;font-synthesis:none;font-optical-sizing:auto;--ink:#172b4d;--muted:#73839d;--line:#e5edf7;--blue:#2864c5;--blue-dark:#174b9b;--blue-soft:#eaf2ff;--surface:#fff;--shadow:0 8px 28px #183b6810}
    *{box-sizing:border-box}[hidden]{display:none!important}body{margin:0;background:linear-gradient(180deg,#f5f8fd 0%,#f1f5fb 100%);color:var(--ink)}button,input,select{font:inherit}button{cursor:pointer}
    body:not(.authenticated) .sidebar,body:not(.authenticated) .app{display:none}
    #login-screen{display:none;min-height:100vh;place-items:center;padding:24px;background:radial-gradient(ellipse at 12% 14%,#90b9f244,transparent 34%),radial-gradient(ellipse at 88% 82%,#527ecb30,transparent 32%),linear-gradient(145deg,#132544,#203b68)}
    body:not(.authenticated) #login-screen{display:grid}
    .login-shell{width:min(100%,1080px);display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,450px);gap:40px;align-items:center}
    .login-info{color:#dce8fb}
    .login-brand{display:flex;align-items:center;gap:14px;margin-bottom:26px}.login-brand .brand-icon{width:56px;height:56px;border-radius:17px}
    .login-brand strong{display:block;font-size:24px;color:#fff;letter-spacing:-.02em}.login-brand small{display:block;font-size:12px;color:#a9bddb;margin-top:3px}
    .login-info h2{font-size:30px;line-height:1.45;margin:0 0 12px;color:#fff;letter-spacing:-.02em}.login-info h2 em{font-style:normal;color:#7fd3a8}
    .login-lead{font-size:14px;line-height:1.9;color:#bfd0e8;margin:0 0 26px;max-width:540px}
    .feature-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px;margin-bottom:22px}
    .feature{display:flex;gap:11px;align-items:flex-start;padding:13px;border-radius:14px;background:#ffffff0d;border:1px solid #ffffff17}
    .feature-icon{flex:none;width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:#ffffff16;font-size:16px}
    .feature strong{display:block;font-size:13px;color:#fff}.feature span{display:block;font-size:11px;line-height:1.7;color:#a9bddb;margin-top:3px}
    .system-info{display:flex;flex-wrap:wrap;gap:8px}.system-chip{display:inline-flex;align-items:center;gap:6px;padding:7px 11px;border-radius:30px;background:#ffffff10;border:1px solid #ffffff1c;font-size:11px;color:#cfdcf0;white-space:nowrap}
    .system-chip .dot{width:7px;height:7px;border-radius:50%;background:#8fa3c2}.system-chip.ok .dot{background:#4cc98a}.system-chip.down .dot{background:#e36f67}
    .login-card{position:relative;width:min(100%,450px);max-height:calc(100vh - 48px);overflow:auto;background:#fff;border:1px solid #ffffffb8;border-radius:22px;padding:34px;box-shadow:0 28px 85px #071a3770}
    .login-card-foot{margin-top:18px;padding-top:14px;border-top:1px solid var(--line);font-size:11px;color:var(--muted);line-height:1.8}
    @media(max-width:900px){.login-shell{grid-template-columns:1fr;gap:22px;justify-items:center}.login-info{max-width:560px;width:100%}.login-info h2{font-size:22px}.login-lead{font-size:13px;margin-bottom:16px}.feature-grid{gap:8px;margin-bottom:14px}.feature{padding:10px}.login-card{max-height:none}}
    @media(max-width:600px){.login-brand{margin-bottom:14px}.login-brand .brand-icon{width:46px;height:46px}.login-brand strong{font-size:20px}.login-info h2{font-size:19px}.feature div span{display:none}.login-forms{order:-1;width:100%;display:grid;justify-items:center}.feature strong{font-size:12px}.feature-icon{width:28px;height:28px;font-size:14px}.feature{align-items:center}}
    .login-card h1{font-size:23px;letter-spacing:-.025em;margin:0 0 8px;color:var(--ink)}.login-card p{font-size:13px;color:var(--muted);margin:0 0 24px;line-height:1.8}
    .login-card .field{margin-bottom:15px}.login-card .button{width:100%;padding:13px}
    .login-error{min-height:20px;margin-top:12px;color:#b3443e;font-size:12px}
    .login-switch{border:0;background:transparent;color:var(--blue);font-size:12px;padding:12px 0 0;text-decoration:none}.login-switch:hover{text-decoration:underline}
    .sidebar{position:fixed;inset:0 0 0 auto;width:264px;background:linear-gradient(180deg,#122544,#18345d 72%,#142b4c);color:#dce8fb;padding:24px 16px;z-index:5;display:flex;flex-direction:column;box-shadow:-10px 0 36px #12284b12}
    .brand{display:flex;align-items:center;gap:12px;padding:0 8px 23px;border-bottom:1px solid #ffffff18;color:white;font-size:18px;font-weight:750;letter-spacing:-.02em}
    .brand-icon{width:42px;height:42px;border-radius:14px;background:#fff;display:grid;place-items:center;padding:3px;overflow:hidden;box-shadow:0 5px 14px #071a3720;flex:none}.brand-icon img{display:block;width:100%;height:100%;object-fit:contain;border-radius:11px}
    .brand small{display:block;color:#a9bddb;font-size:11px;font-weight:450;margin-top:4px;letter-spacing:0}
    .nav-label{font-size:10px;letter-spacing:.08em;color:#91a7c8;padding:24px 12px 10px}
    .nav{display:flex;flex-direction:column;gap:6px}.nav a{position:relative;display:flex;align-items:center;gap:12px;padding:12px 13px;border-radius:11px;color:#c6d4e9;text-decoration:none;font-size:13px;transition:background .18s,color .18s,transform .18s}
    .nav a:hover{background:#ffffff12;color:white;transform:translateX(-2px)}.nav a.active{background:linear-gradient(100deg,#3477d7,#2864c5);color:#fff;box-shadow:0 7px 18px #0a1e3e45}.nav-icon{width:21px;text-align:center;font-size:16px;color:#afc3e0}.nav a.active .nav-icon{color:#fff}
    .sidebar-foot{margin-top:auto;background:#ffffff0d;border:1px solid #ffffff18;border-radius:12px;padding:13px;font-size:11px;line-height:1.9;color:#bfd0e8}
    .app{margin-right:264px;min-height:100vh}.topbar{height:76px;background:#ffffffed;border-bottom:1px solid var(--line);backdrop-filter:blur(14px);display:flex;align-items:center;justify-content:space-between;padding:0 32px;position:sticky;top:0;z-index:3}
    .top-title{font-size:17px;font-weight:750;letter-spacing:-.02em}.top-subtitle{font-size:11px;color:var(--muted);margin-top:4px}.top-actions{display:flex;align-items:center;gap:12px}.local-pill{border:1px solid #cbe9d7;background:#effaf3;color:#268052;border-radius:30px;padding:8px 12px;font-size:11px;font-weight:650;white-space:nowrap}
    .avatar{width:38px;height:38px;border-radius:50%;display:grid;place-items:center;background:var(--blue-soft);color:var(--blue-dark);font-weight:750;font-size:13px;border:1px solid #d7e6fb}
    main{max-width:1560px;margin:0 auto;padding:30px 32px 54px}.page-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin-bottom:21px}.page-head h1{font-size:24px;letter-spacing:-.03em;margin:0}.page-head p{margin:6px 0 0;color:var(--muted);font-size:12px}
    .notice{background:#edf5ff;border:1px solid #d8e8ff;color:#365b8a;border-radius:12px;padding:13px 16px;margin-bottom:20px;font-size:12px;line-height:1.85}
    .stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;margin-bottom:18px}.stat,.panel{background:var(--surface);border:1px solid var(--line);border-radius:16px;box-shadow:var(--shadow)}
    .stat{padding:19px;min-height:122px;position:relative;overflow:hidden;transition:transform .18s,box-shadow .18s}.stat:hover{transform:translateY(-3px);box-shadow:0 14px 32px #183b6818}.stat-label{font-size:11px;color:var(--muted);font-weight:600}.stat-value{display:block;font-size:28px;line-height:1.2;margin-top:12px;font-weight:780;color:var(--ink)}.stat-foot{font-size:10px;color:#8797ae;margin-top:6px}.stat-icon{position:absolute;left:17px;top:17px;width:38px;height:38px;border-radius:12px;background:var(--blue-soft);color:var(--blue);display:grid;place-items:center;font-size:18px}
    .stat:nth-child(1) .stat-icon{background:#e9f3ff;color:#3978c7}.stat:nth-child(2) .stat-icon{background:#fff4df;color:#c58a20}.stat:nth-child(3) .stat-icon{background:#f0eaff;color:#8162c8}
    .stat.profit{background:linear-gradient(135deg,#1b4d92,#286dc9);border-color:#2864b5}.stat.profit .stat-label,.stat.profit .stat-foot{color:#d1e4ff}.stat.profit .stat-value{color:#fff}.stat.profit .stat-icon{background:#ffffff20;color:#fff}
    .grid-two{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(290px,.9fr);gap:17px;margin-bottom:17px}.panel{overflow:hidden;scroll-margin-top:94px;transition:box-shadow .18s}.panel:hover{box-shadow:0 12px 34px #183b6815}.panel-head{padding:18px 20px;border-bottom:1px solid #edf2f8;display:flex;align-items:center;justify-content:space-between;gap:10px}.panel-head h2{font-size:14px;margin:0;letter-spacing:-.01em}.panel-head p{margin:5px 0 0;font-size:10px;color:var(--muted)}.panel-body{padding:19px 20px}.muted{font-size:10px;color:var(--muted)}
    .status-list{display:flex;flex-direction:column;gap:16px}.status-row{display:grid;grid-template-columns:110px 1fr 34px;align-items:center;gap:11px;font-size:11px}.status-name{color:#62738c}.status-count{text-align:left;color:#344863;font-weight:700}.progress{height:9px;border-radius:10px;background:#edf2f8;overflow:hidden}.progress span{height:100%;display:block;border-radius:10px;min-width:0;transition:width .25s}.progress .p-yellow{background:#edb54b}.progress .p-blue{background:#4d8be0}.progress .p-purple{background:#8b70d3}.progress .p-green{background:#39af79}.progress .p-red{background:#e36f67}
    .shipping-grid{display:grid;grid-template-columns:1fr 1fr;gap:11px}.ship-item{padding:14px;border:1px solid #edf2f8;border-radius:12px;background:#f8faff}.ship-item label{display:block;font-size:10px;color:var(--muted)}.ship-item strong{display:block;font-size:23px;margin-top:7px;color:var(--ink)}.ship-item small{font-size:10px;color:#8797ae}
    .profit-list{display:flex;flex-direction:column;gap:13px}.profit-line{display:flex;justify-content:space-between;gap:10px;font-size:11px}.profit-line span:first-child{color:#71819a}.profit-line strong{font-weight:700;color:#263b59}.profit-line.total{border-top:1px solid var(--line);padding-top:13px;font-size:13px}.estimate-note{font-size:10px;color:#8797ae;line-height:1.8;margin-top:15px}
    .button{border:0;border-radius:9px;background:linear-gradient(135deg,#3476d2,#2864c5);color:#fff;font-weight:700;padding:10px 14px;font-size:11px;box-shadow:0 4px 10px #2864c526;transition:transform .16s,box-shadow .16s,background .16s}.button:hover{background:linear-gradient(135deg,#2868c4,#1d55a9);transform:translateY(-1px);box-shadow:0 7px 15px #2864c533}.button.secondary{background:#f1f5fb;color:#385576;border:1px solid #e2eaf4;box-shadow:none}.button.secondary:hover{background:#e9f1fc;color:#234e8b}.button:focus-visible,.login-switch:focus-visible,.nav a:focus-visible{outline:3px solid #8fb8f2;outline-offset:2px}.button:disabled{opacity:.5;cursor:not-allowed;transform:none;box-shadow:none}
    .form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.field{display:flex;flex-direction:column;gap:6px}.field.full{grid-column:1/-1}.field label{font-size:10px;font-weight:700;color:#536781}.field input,.field select{border:1px solid #dce6f2;border-radius:9px;padding:11px 12px;background:#fff;color:var(--ink);min-width:0;font-size:11px;transition:border-color .15s,box-shadow .15s}.field input::placeholder{color:#a3b0c2}.field input:focus,.field select:focus,.order-actions select:focus,.chat-compose input:focus{outline:none;border-color:#6d9ee0;box-shadow:0 0 0 3px #dceaff}.form-actions{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:14px}
    .orders-list{display:flex;flex-direction:column;gap:9px;max-height:430px;overflow:auto}.order{border:1px solid #e8eef6;border-radius:11px;padding:13px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:center;transition:border-color .15s,background .15s}.order:hover{border-color:#c9daf1;background:#fbfdff}.order-title{font-size:12px;font-weight:750;color:#263b59}.order-meta{font-size:10px;color:#71819a;margin-top:6px;line-height:1.8;overflow-wrap:anywhere}.order-actions{display:flex;align-items:center;gap:7px;flex-wrap:wrap}.order-actions select{font-size:10px;padding:8px;border:1px solid #dce6f2;border-radius:8px;max-width:150px;background:white;color:var(--ink)}
    .badge{display:inline-flex;padding:4px 8px;border-radius:20px;background:#eef3fa;color:#435873;font-size:9px;font-weight:750;white-space:nowrap}.badge.awaiting_confirmation{background:#fff5df;color:#93660d}.badge.confirmed,.badge.processing{background:#eaf2ff;color:#3b65ad}.badge.shipped{background:#f0eaff;color:#7257ad}.badge.delivered{background:#e6f7ed;color:#26834e}.badge.cancelled{background:#fff0ee;color:#aa4b45}
    .chat-layout{display:grid;grid-template-columns:minmax(145px,.4fr) minmax(0,1fr);min-height:400px}.chat-list{background:#f8faff;border-left:1px solid #edf2f8;overflow:auto;max-height:450px}.chat-item{padding:13px 11px;border-bottom:1px solid #e9eff7;cursor:pointer;transition:background .15s}.chat-item:hover{background:#edf4ff}.chat-item.active{background:#eaf2ff;border-right:3px solid var(--blue)}.chat-customer{font-size:11px;font-weight:750;color:#2a405f}.chat-preview{font-size:10px;color:#7889a2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:6px}.chat-main{display:flex;flex-direction:column;min-width:0}.chat-top{padding:12px 14px;border-bottom:1px solid #eaf0f7;display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:11px;font-weight:700}.messages{padding:14px;display:flex;flex-direction:column;gap:10px;flex:1;max-height:320px;min-height:220px;overflow:auto;background:#f5f8fd}.bubble{max-width:86%;padding:10px 12px;border-radius:13px;font-size:11px;line-height:1.75;white-space:pre-wrap;overflow-wrap:anywhere;box-shadow:0 2px 5px #1b3f690a}.bubble.customer{align-self:flex-start;background:white;border:1px solid #e6edf6}.bubble.assistant{align-self:flex-end;background:#e3efff;color:#26496f}.bubble.agent{align-self:flex-end;background:#e4f6eb;color:#235d3b}.bubble time{display:block;color:#8494aa;font-size:9px;margin-top:5px}.chat-compose{padding:11px;display:flex;gap:8px}.chat-compose input{flex:1;min-width:0;border:1px solid #dce6f2;border-radius:9px;padding:10px 11px;font-size:11px}.chat-controls{display:flex;gap:8px;padding:0 11px 12px}
    .table-wrap{overflow-x:auto}.data-table{border-collapse:collapse;width:100%;font-size:11px}.data-table th,.data-table td{text-align:right;padding:12px;border-bottom:1px solid #eaf0f7;white-space:nowrap}.data-table th{font-size:10px;color:#6d7e97;font-weight:750;background:#f7f9fd}.data-table tbody tr:hover{background:#f8fbff}.product-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.product-card{border:1px solid #e7eef7;border-radius:12px;padding:15px;background:linear-gradient(150deg,#fff,#fbfdff);transition:transform .16s,border-color .16s,box-shadow .16s}.product-card:hover{transform:translateY(-2px);border-color:#cbdcf2;box-shadow:0 8px 18px #183b6810}.product-card strong{display:block;font-size:12px;color:#2c4261}.product-card p{font-size:10px;color:#7788a0;line-height:1.7;min-height:34px}.product-card span{font-size:12px;color:var(--blue);font-weight:750}
    .activity-list{display:flex;flex-direction:column;gap:0}.activity{padding:12px 3px;border-bottom:1px solid #eaf0f7;display:flex;justify-content:space-between;gap:12px;font-size:11px}.activity:last-child{border-bottom:0}.activity span{color:#536681}.activity time{font-size:9px;color:#8797ae;white-space:nowrap}
    .empty{padding:24px;text-align:center;color:#8292a9;font-size:11px}.menu-toggle{display:none;border:0;background:transparent;font-size:22px;color:#354360;border-radius:8px;padding:5px}
    #toast{position:fixed;left:20px;bottom:20px;background:#18345d;color:white;padding:12px 16px;border-radius:10px;box-shadow:0 8px 24px #12284b30;font-size:12px;opacity:0;transform:translateY(8px);transition:.18s;pointer-events:none;z-index:9}#toast.visible{opacity:1;transform:translateY(0)}.error{color:#b3443e}
    @media(max-width:1120px){.stats{grid-template-columns:repeat(2,minmax(0,1fr))}.grid-two{grid-template-columns:1fr 1fr}.product-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
    @media(max-width:850px){.sidebar{transform:translateX(100%);transition:transform .2s;box-shadow:-10px 0 35px #111a3240}.sidebar.open{transform:translateX(0)}.app{margin-right:0}.menu-toggle{display:block}.topbar{padding:0 20px}.top-actions{gap:9px}main{padding:24px 20px 42px}.grid-two{grid-template-columns:1fr}}
    @media(max-width:600px){#login-screen{padding:12px}.login-card{padding:25px 21px;border-radius:18px;max-height:calc(100vh - 24px)}.topbar{height:64px;padding:0 12px}.top-title{font-size:14px}.top-subtitle{font-size:9px}.local-pill{font-size:9px;padding:6px 8px}.avatar{display:none}.top-actions{gap:6px}.top-actions .button{padding:8px;font-size:10px}#store-switcher{max-width:120px}main{padding:18px 12px 34px}.page-head{align-items:flex-start;flex-direction:column}.page-head h1{font-size:20px}.stats{gap:9px}.stat{padding:13px;min-height:105px;border-radius:13px}.stat-value{font-size:22px}.stat-icon{left:11px;top:11px;width:31px;height:31px}.grid-two{gap:11px;margin-bottom:11px}.panel{border-radius:13px}.panel-head,.panel-body{padding:14px}.status-row{grid-template-columns:90px 1fr 25px;gap:7px;font-size:10px}.product-grid{grid-template-columns:1fr}.chat-layout{grid-template-columns:108px minmax(0,1fr)}.chat-list{max-height:400px}.chat-item{padding:11px 7px}.chat-customer{font-size:10px}.chat-controls{flex-wrap:wrap}.order{grid-template-columns:1fr}.order-actions{justify-content:flex-start}.form-grid{grid-template-columns:1fr}.field.full{grid-column:auto}}
    @media(prefers-reduced-motion:reduce){*,*::before,*::after{scroll-behavior:auto!important;transition:none!important}}
  </style>
</head>
<body>
  <section id="login-screen" aria-label="تسجيل الدخول">
   <div class="login-shell">
    <aside class="login-info" aria-label="معلومات التطبيق">
      <div class="login-brand"><span class="brand-icon"><img src="/icons/icon-192.png" alt="شعار Morocco COD"></span><span><strong>Morocco COD</strong><small>منصة إدارة طلبات الدفع عند الاستلام</small></span></div>
      <h2>كل طلبات متجرك في مكان واحد، <em>من التأكيد حتى التسليم.</em></h2>
      <p class="login-lead">نظام عربي لإدارة تجارة الدفع عند الاستلام في المغرب: تابع الطلبات والمخزون والزبناء والأرباح، واستورد طلبات متجرك من YouCan تلقائياً.</p>
      <div class="feature-grid">
        <div class="feature"><span class="feature-icon">📦</span><div><strong>الطلبات</strong><span>تأكيد، تحضير، شحن وتسليم مع تتبع كل حالة.</span></div></div>
        <div class="feature"><span class="feature-icon">🏷️</span><div><strong>المنتجات والمخزون</strong><span>الأسعار بالدرهم والكمية المتوفرة لكل منتج.</span></div></div>
        <div class="feature"><span class="feature-icon">👥</span><div><strong>الزبناء</strong><span>سجل كل زبون: عدد طلباته ومجموع مشترياته.</span></div></div>
        <div class="feature"><span class="feature-icon">📊</span><div><strong>الأرباح والمصاريف</strong><span>المداخيل، تكلفة السلع والتوصيل، والربح الصافي.</span></div></div>
        <div class="feature"><span class="feature-icon">🔄</span><div><strong>ربط YouCan</strong><span>مزامنة الطلبات الجديدة من متجرك عبر Webhooks.</span></div></div>
        <div class="feature"><span class="feature-icon">💬</span><div><strong>محادثات الزبناء</strong><span>ردود مساعدة وتحويل المحادثة لموظف عند الحاجة.</span></div></div>
      </div>
      <div class="system-info" aria-label="معلومات النظام">
        <span class="system-chip" id="login-server-status"><span class="dot"></span><span>جارٍ فحص الخادم…</span></span>
        <span class="system-chip">🔒 كلمات مرور مشفّرة · موافقة المالك على الحسابات</span>
        <span class="system-chip">📱 يُثبَّت على Android وiPhone وWindows</span>
        <span class="system-chip">الإصدار 0.1.0</span>
      </div>
    </aside>
    <div class="login-forms">
    <form id="login-form" class="login-card">
      <span class="brand-icon" style="margin-bottom:17px"><img src="/icons/icon-192.png" alt="شعار Morocco COD"></span>
      <h1>تسجيل الدخول</h1>
      <p>أدخل بيانات المسؤول للوصول إلى لوحة إدارة Morocco COD.</p>
      <div class="field"><label for="login-username">اسم المستخدم</label><input id="login-username" name="username" autocomplete="username" required maxlength="100"></div>
      <div class="field"><label for="login-password">كلمة المرور</label><input id="login-password" name="password" type="password" autocomplete="current-password" required maxlength="200"></div>
      <button class="button" type="submit">دخول</button>
      <div id="login-error" class="login-error" role="alert" aria-live="polite"></div>
      <button class="login-switch" id="show-register" type="button">إنشاء حساب جديد</button>
      <div class="login-card-foot">الجلسة تبقى مفتوحة 8 ساعات، وبعد 5 محاولات خاطئة يتوقف الدخول مؤقتاً لحماية الحساب.</div>
    </form>
    <form id="register-form" class="login-card" hidden>
      <span class="brand-icon" style="margin-bottom:17px"><img src="/icons/icon-192.png" alt="شعار Morocco COD"></span>
      <h1>إنشاء حساب جديد</h1>
      <p id="registration-help">أدخل معلوماتك ومتجرك. الحساب الجديد يتفعّل بعد موافقة مالك الموقع.</p>
      <div class="field"><label for="register-full-name">الاسم الكامل</label><input id="register-full-name" name="fullName" autocomplete="name" required minlength="2" maxlength="100" placeholder="مثال: محمد العلوي"></div>
      <div class="field"><label for="register-email">البريد الإلكتروني</label><input id="register-email" name="email" type="email" autocomplete="email" required maxlength="254" placeholder="name@example.com"></div>
      <div class="field"><label for="register-phone">رقم الهاتف المغربي</label><input id="register-phone" name="phone" type="tel" autocomplete="tel" inputmode="tel" required maxlength="30" placeholder="0612345678"></div>
      <div class="field"><label for="register-store-name">اسم المتجر</label><input id="register-store-name" name="storeName" autocomplete="organization" required minlength="2" maxlength="100" placeholder="مثال: متجر الأطلس"></div>
      <div class="field"><label for="register-username">اسم المستخدم</label><input id="register-username" name="username" autocomplete="username" required minlength="3" maxlength="100"></div>
      <div class="field"><label for="register-password">كلمة المرور</label><input id="register-password" name="password" type="password" autocomplete="new-password" required minlength="12" maxlength="200" aria-describedby="password-help"><small id="password-help" class="muted">12 حرفًا على الأقل.</small></div>
      <div class="field"><label for="register-password-confirm">تأكيد كلمة المرور</label><input id="register-password-confirm" name="passwordConfirm" type="password" autocomplete="new-password" required minlength="12" maxlength="200"></div>
      <button class="button" type="submit">إرسال طلب التسجيل</button>
      <div id="register-error" class="login-error" role="alert" aria-live="polite"></div>
      <button class="login-switch" id="show-login" type="button">لديك حساب؟ تسجيل الدخول</button>
    </form>
    </div>
   </div>
  </section>
  <aside class="sidebar" id="sidebar">
    <div class="brand"><span class="brand-icon"><img src="/brand-logo.jfif" alt="شعار Morocco COD"></span><span>Morocco COD<small>منصة إدارة الطلبات</small></span></div>
    <div class="nav-label">القائمة الرئيسية</div>
    <nav class="nav" aria-label="التنقل الرئيسي">
      <a class="active" href="#overview"><span class="nav-icon">▦</span>الإحصائيات</a>
      <a href="#owner-registrations" id="registrations-nav" hidden><span class="nav-icon">♧</span>طلبات الحسابات</a>
      <a href="#orders-section"><span class="nav-icon">▤</span>الطلبات</a>
      <a href="#youcan-integration"><span class="nav-icon">↔</span>ربط YouCan</a>
      <a href="#customers-section"><span class="nav-icon">♙</span>الزبناء</a>
      <a href="#products-section"><span class="nav-icon">▣</span>المنتجات</a>
      <a href="#expenses-section"><span class="nav-icon">◉</span>المصاريف</a>
      <a href="#activity-section"><span class="nav-icon">◷</span>السجل</a>
      <a href="#inbox-section"><span class="nav-icon">▧</span>صندوق الوارد</a>
    </nav>
    <div class="sidebar-foot">بيئة محلية تجريبية<br>لا يوجد اتصال بـ WhatsApp أو Claude الحقيقيين.</div>
  </aside>
  <div class="app">
    <header class="topbar">
      <div style="display:flex;align-items:center;gap:12px"><button class="menu-toggle" id="menu-toggle" type="button" aria-label="فتح القائمة">☰</button><div><div class="top-title">لوحة إدارة Morocco COD</div><div class="top-subtitle">إدارة الطلبات وخدمة الزبناء</div></div></div>
      <div class="top-actions"><select id="store-switcher" hidden aria-label="إدارة متجر" class="button secondary"></select><button class="button secondary" id="install-app" type="button" hidden>⬇ تثبيت التطبيق</button><span class="local-pill">● وضع محلي تجريبي</span><span class="avatar" aria-label="المسؤول">م</span><button class="button secondary" id="logout" type="button">تسجيل الخروج</button></div>
    </header>
    <main>
      <section id="owner-registrations" hidden>
        <div class="page-head"><div><h1>طلبات الحسابات</h1><p>راجع الطلبات ووافق على الحسابات قبل تفعيلها.</p></div><button class="button secondary" id="refresh-registrations" type="button">تحديث الطلبات</button></div>
        <article class="panel"><div class="panel-head"><div><h2>طلبات تنتظر الموافقة</h2><p>الحسابات المقبولة فقط يمكنها تسجيل الدخول وإدارة متجرها.</p></div></div><div class="panel-body"><div class="orders-list" id="pending-registrations"></div></div></article>
      </section>
      <section id="overview">
        <div class="page-head"><div><h1>الإحصائيات</h1><p>نظرة عامة على الطلبات والتوصيل والأرباح التقديرية</p></div><span class="muted">بيانات محفوظة محلياً · MAD</span></div>
        <div class="notice"><strong>لوحة داخلية تجريبية وليست متجراً عاماً.</strong> استخدم بيانات وهمية فقط. رسائل واتساب وردود الذكاء الاصطناعي محاكاة محلية؛ لا تُرسل أي رسائل حقيقية. صافي الربح والمصاريف أرقام تقديرية توضيحية وليست محاسبة فعلية.</div>
        <section class="stats" aria-label="ملخص الإحصائيات">
          <div class="stat"><span class="stat-icon">▤</span><span class="stat-label">إجمالي الطلبات</span><strong class="stat-value" id="stat-total">0</strong><div class="stat-foot">جميع الطلبات المسجلة</div></div>
          <div class="stat"><span class="stat-icon">◷</span><span class="stat-label">بانتظار التأكيد</span><strong class="stat-value" id="stat-pending">0</strong><div class="stat-foot">تحتاج موافقة صريحة</div></div>
          <div class="stat"><span class="stat-icon">➜</span><span class="stat-label">قيد التوصيل</span><strong class="stat-value" id="stat-shipping">0</strong><div class="stat-foot">تحضير أو شحن</div></div>
          <div class="stat profit"><span class="stat-icon">◈</span><span class="stat-label">صافي الربح التقديري</span><strong class="stat-value" id="stat-profit">0 د.م.</strong><div class="stat-foot">من الطلبات المسلّمة فقط</div></div>
        </section>
        <section class="grid-two">
          <article class="panel">
            <div class="panel-head"><div><h2>حالة الطلبات</h2><p>توزيع الطلبات حسب المرحلة الحالية</p></div><span class="muted" id="status-total">0 طلب</span></div>
            <div class="panel-body"><div class="status-list" id="status-bars"></div></div>
          </article>
          <article class="panel">
            <div class="panel-head"><div><h2>ملخص التوصيل</h2><p>مؤشرات المتابعة المحلية</p></div></div>
            <div class="panel-body"><div class="shipping-grid">
              <div class="ship-item"><label>تم التسليم</label><strong id="ship-delivered">0</strong><small>طلب ناجح</small></div>
              <div class="ship-item"><label>في الطريق</label><strong id="ship-active">0</strong><small>تحضير أو شحن</small></div>
              <div class="ship-item"><label>ملغى</label><strong id="ship-cancelled">0</strong><small>طلب ملغى</small></div>
              <div class="ship-item"><label>معدل التسليم</label><strong id="ship-rate">0%</strong><small>من الطلبات المحسومة</small></div>
            </div></div>
          </article>
        </section>
        <section class="grid-two">
          <article class="panel">
            <div class="panel-head"><div><h2>تفصيل الربح</h2><p>تقدير توضيحي للطلبات المسلّمة فقط</p></div><span class="badge">تجريبي</span></div>
            <div class="panel-body"><div class="profit-list">
              <div class="profit-line"><span>إيرادات الطلبات المسلّمة</span><strong id="profit-revenue">0 د.م.</strong></div>
              <div class="profit-line"><span>تكلفة المنتجات (تقدير 50%)</span><strong id="profit-cost">− 0 د.م.</strong></div>
              <div class="profit-line"><span>التوصيل (تقدير 25 د.م. لكل طلب)</span><strong id="profit-delivery">− 0 د.م.</strong></div>
              <div class="profit-line total"><span>صافي الربح التقديري</span><strong id="profit-net">0 د.م.</strong></div>
            </div><div class="estimate-note">الافتراضات ثابتة لأغراض عرض النموذج فقط؛ لا تمثل تكلفة فعلية أو بيانات محاسبية.</div></div>
          </article>
          <article class="panel">
            <div class="panel-head"><div><h2>صندوق الوارد</h2><p>محادثات الدعم والتحويل للموظف</p></div><a class="button secondary" href="#inbox-section">فتح المحادثات</a></div>
            <div class="panel-body"><div class="shipping-grid">
              <div class="ship-item"><label>كل المحادثات</label><strong id="stat-chats">0</strong><small>محاكاة WhatsApp</small></div>
              <div class="ship-item"><label>تحتاج موظفاً</label><strong id="stat-human">0</strong><small>بعد التسليم البشري</small></div>
            </div><p class="muted" style="line-height:1.8;margin:13px 0 0">الرد الآلي يعمل عبر محاكي Claude المحلي فقط. لن يتم إرسال رسائل فعلية.</p></div>
          </article>
        </section>
      </section>
      <section id="youcan-integration" class="grid-two">
        <article class="panel">
          <div class="panel-head"><div><h2>مزامنة متجر YouCan</h2><p>استيراد الطلبات إلى لوحة Morocco COD دون تغيير بيانات المتجر</p></div><span class="badge" id="youcan-state">جارٍ التحقق…</span></div>
          <div class="panel-body">
            <p id="youcan-store" class="muted" aria-live="polite">يتم التحقق من إعداد الاتصال.</p>
            <p id="youcan-setup" class="notice" hidden>يلزم إعداد PUBLIC_APP_URL وبيانات تطبيق YouCan ومفتاح تشفير الرموز على الخادم.</p>
            <div class="form-actions" style="justify-content:flex-start;flex-wrap:wrap">
              <button class="button" id="youcan-connect" type="button" hidden>ربط متجر YouCan</button>
              <button class="button" id="youcan-sync" type="button" hidden>مزامنة الطلبات الآن</button>
              <button class="button secondary" id="youcan-retry" type="button" hidden>إعادة محاولة الأحداث المتعثرة</button>
              <button class="button secondary" id="youcan-disconnect" type="button" hidden>فصل المتجر</button>
            </div>
            <div class="shipping-grid" style="margin-top:16px">
              <div class="ship-item"><label>تم استيراده</label><strong id="youcan-imported">0</strong><small>طلب جديد</small></div>
              <div class="ship-item"><label>تم تحديث بياناته</label><strong id="youcan-updated">0</strong><small>دون استبدال التعديلات المحلية</small></div>
              <div class="ship-item"><label>تم تجاوزه</label><strong id="youcan-skipped">0</strong><small>مكرر أو خارج النطاق</small></div>
              <div class="ship-item"><label>تعذر استيراده</label><strong id="youcan-failed">0</strong><small>راجع سجل الأخطاء</small></div>
            </div>
            <p class="muted" id="youcan-last-sync" style="line-height:1.8"></p>
            <div id="youcan-errors" class="orders-list" aria-live="polite"></div>
          </div>
        </article>
        <article class="panel">
          <div class="panel-head"><div><h2>حالات الطلبات المستوردة</h2><p>تبقى الحالة المحلية بانتظار التأكيد؛ حالات YouCan اقتراحات فقط</p></div></div>
          <div class="panel-body"><p class="muted" style="line-height:1.9">لا يتم تأكيد الطلب أو اعتباره مسلّماً تلقائياً. راجع أي تعارض واختر إبقاء الحالة المحلية؛ لن ترسل المزامنة رسائل أو تنشئ شحنات.</p></div>
        </article>
      </section>
      <section class="grid-two">
        <article class="panel" id="orders-section">
          <div class="panel-head"><div><h2>إدارة الطلبات</h2><p>أنشئ طلبات COD تجريبية وتابع حالتها</p></div><button class="button secondary" id="refresh-orders" type="button">تحديث</button></div>
          <div class="panel-body">
            <form id="order-form">
              <div class="form-grid">
                <div class="field"><label for="customer">اسم الزبون (وهمي)</label><input id="customer" name="customerName" required maxlength="100" placeholder="مثال: زبون تجريبي"></div>
                <div class="field"><label for="phone">رقم هاتف مغربي تجريبي</label><input id="phone" name="phone" required placeholder="0612345678"></div>
                <div class="field"><label for="product">المنتج</label><select id="product" name="productId" required></select></div>
                <div class="field"><label for="quantity">الكمية</label><input id="quantity" name="quantity" type="number" min="1" max="10" value="1" required></div>
                <div class="field full"><label for="address">عنوان التوصيل الوهمي</label><input id="address" name="address" required minlength="5" maxlength="300" placeholder="الحي، المدينة"></div>
              </div>
              <div class="form-actions"><span class="muted" id="order-total">الإجمالي: — د.م.</span><button class="button" type="submit">إنشاء طلب COD</button></div>
            </form>
            <div class="orders-list" id="orders" style="margin-top:15px"><div class="empty">جارٍ تحميل الطلبات…</div></div>
          </div>
        </article>
        <article class="panel" id="customers-section">
          <div class="panel-head"><div><h2>الزبناء</h2><p>جهات الاتصال المستخرجة من الطلبات التجريبية</p></div><span class="badge" id="customer-count">0</span></div>
          <div class="panel-body table-wrap"><table class="data-table"><thead><tr><th>الاسم</th><th>الهاتف</th><th>الطلبات</th><th>المجموع</th></tr></thead><tbody id="customers"><tr><td colspan="4" class="empty">لا توجد بيانات بعد</td></tr></tbody></table></div>
        </article>
      </section>
      <section class="grid-two">
        <article class="panel" id="products-section">
          <div class="panel-head"><div><h2>المنتجات</h2><p>كتالوج وهمي بالدرهم المغربي</p></div></div>
          <div class="panel-body"><div id="products" class="product-grid"></div></div>
        </article>
        <article class="panel" id="expenses-section">
          <div class="panel-head"><div><h2>المصاريف التقديرية</h2><p>مرتبطة بالطلبات التي تم تسليمها</p></div></div>
          <div class="panel-body"><div class="profit-list">
            <div class="profit-line"><span>تكلفة المنتجات المقدّرة</span><strong id="expense-products">0 د.م.</strong></div>
            <div class="profit-line"><span>تكلفة التوصيل المقدّرة</span><strong id="expense-delivery">0 د.م.</strong></div>
            <div class="profit-line total"><span>مجموع المصاريف التقديري</span><strong id="expense-total">0 د.م.</strong></div>
          </div><div class="estimate-note">ليست هذه مصاريف فعلية؛ إنها افتراضات ثابتة للعرض المحلي.</div></div>
        </article>
      </section>
      <section class="grid-two">
        <article class="panel" id="activity-section">
          <div class="panel-head"><div><h2>السجل والنشاط</h2><p>ملخص محلي للحالات والرسائل الأخيرة</p></div></div>
          <div class="panel-body"><div id="activity" class="activity-list"><div class="empty">لا يوجد نشاط بعد</div></div></div>
        </article>
        <article class="panel" id="inbox-section">
          <div class="panel-head"><div><h2>صندوق وارد الدعم</h2><p>رسائل WhatsApp الواردة وردود AI المحاكية</p></div><span class="badge">محلي فقط</span></div>
          <div class="panel-body">
            <form id="conversation-form" class="form-actions" style="margin:0 0 12px">
              <input id="new-chat-phone" required placeholder="هاتف تجريبي · 0612345678" aria-label="رقم هاتف تجريبي" style="flex:1;min-width:0;border:1px solid #e0e5ed;border-radius:8px;padding:9px;font-size:11px">
              <button class="button" type="submit">محادثة جديدة</button>
            </form>
            <div class="chat-layout">
              <div id="chat-list" class="chat-list"><div class="empty">لا توجد محادثات</div></div>
              <div class="chat-main">
                <div id="chat-top" class="chat-top"><span>اختر محادثة أو أنشئ واحدة</span></div>
                <div id="messages" class="messages"><div class="empty">ستظهر الرسائل وردود AI هنا</div></div>
                <form id="message-form" class="chat-compose"><input id="message-text" required maxlength="2000" placeholder="رسالة واردة تجريبية من WhatsApp…" aria-label="محاكاة رسالة زبون"><button class="button" type="submit">محاكاة</button></form>
                <div class="chat-controls"><button id="handoff" class="button secondary" type="button" disabled>تسليم لموظف</button><button id="reply-mode" class="button secondary" type="button" disabled>رد الموظف</button></div>
              </div>
            </div>
          </div>
        </article>
      </section>
    </main>
  </div>
  <div id="toast" role="status" aria-live="polite"></div>
  <div id="offline-banner" role="status" hidden>أنت غير متصل بالإنترنت — البيانات ستتحدث عند رجوع الاتصال.</div>
  <div id="ios-install-hint" role="dialog" aria-label="تثبيت التطبيق" hidden>لتثبيت التطبيق على iPhone: اضغط زر المشاركة <strong>⎋</strong> ثم «إضافة إلى الشاشة الرئيسية».<button type="button" id="ios-install-close">حسناً</button></div>
  <script>
    (function(){
      var deferredPrompt=null,installButton=document.getElementById("install-app"),iosHint=document.getElementById("ios-install-hint"),offline=document.getElementById("offline-banner");
      var standalone=window.matchMedia("(display-mode: standalone)").matches||window.navigator.standalone===true;
      var isIos=/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
      if("serviceWorker" in navigator)window.addEventListener("load",function(){navigator.serviceWorker.register("/sw.js").catch(function(){})});
      window.addEventListener("beforeinstallprompt",function(event){event.preventDefault();deferredPrompt=event;installButton.hidden=false});
      window.addEventListener("appinstalled",function(){deferredPrompt=null;installButton.hidden=true});
      if(isIos&&!standalone)installButton.hidden=false;
      installButton.addEventListener("click",async function(){if(deferredPrompt){deferredPrompt.prompt();await deferredPrompt.userChoice;deferredPrompt=null;installButton.hidden=true;return}if(isIos)iosHint.hidden=false});
      document.getElementById("ios-install-close").addEventListener("click",function(){iosHint.hidden=true});
      function updateOnline(){offline.hidden=navigator.onLine}
      window.addEventListener("online",updateOnline);window.addEventListener("offline",updateOnline);updateOnline();
    })();
    (function(){
      var products=[],orders=[],conversations=[],selectedId=null,selectedStoreKey=null,toastTimer;
      var statusLabels={awaiting_confirmation:"بانتظار التأكيد",confirmed:"مؤكد",processing:"قيد التحضير",shipped:"في الطريق",delivered:"تم التسليم",cancelled:"ملغى"};
      var statusColors={awaiting_confirmation:"p-yellow",confirmed:"p-blue",processing:"p-purple",shipped:"p-blue",delivered:"p-green",cancelled:"p-red"};
      function el(id){return document.getElementById(id)}
      function esc(value){return String(value).replace(/[&<>"']/g,function(ch){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]})}
      function money(value){return new Intl.NumberFormat("ar-MA",{maximumFractionDigits:0}).format(value)+" د.م."}
      function notify(text,error){var node=el("toast");node.textContent=text;node.classList.add("visible");node.classList.toggle("error",!!error);clearTimeout(toastTimer);toastTimer=setTimeout(function(){node.classList.remove("visible")},3200)}
      async function api(path,options){var headers=Object.assign({},options&&options.headers||{});if(options&&options.body!==undefined&&!headers["content-type"])headers["content-type"]="application/json";if(selectedStoreKey)headers["x-store-account"]=selectedStoreKey;var response=await fetch(path,Object.assign({},options||{},{headers:headers}));var data=await response.json();if(response.status===401&&path!=="/auth/session"){document.body.classList.remove("authenticated");throw new Error("انتهت الجلسة. سجل الدخول من جديد.")}if(!response.ok)throw new Error(data.error||"تعذر إكمال الطلب");return data}
      function selectedProduct(){return products.find(function(p){return p.id===el("product").value})}
      function updateTotal(){var product=selectedProduct(),quantity=Number(el("quantity").value||1);el("order-total").textContent="الإجمالي: "+money(product?product.priceMad*quantity:0)}
      function renderStats(){var delivered=orders.filter(function(o){return o.status==="delivered"}),active=orders.filter(function(o){return o.status==="processing"||o.status==="shipped"}),revenue=delivered.reduce(function(sum,o){return sum+o.totalMad},0),cost=Math.round(revenue*.5),delivery=delivered.length*25,net=revenue-cost-delivery;el("stat-total").textContent=orders.length;el("stat-pending").textContent=orders.filter(function(o){return o.status==="awaiting_confirmation"}).length;el("stat-shipping").textContent=active.length;el("stat-profit").textContent=money(net);el("stat-chats").textContent=conversations.length;el("stat-human").textContent=conversations.filter(function(c){return c.status==="human"}).length;el("ship-delivered").textContent=delivered.length;el("ship-active").textContent=active.length;el("ship-cancelled").textContent=orders.filter(function(o){return o.status==="cancelled"}).length;var closed=delivered.length+orders.filter(function(o){return o.status==="cancelled"}).length;el("ship-rate").textContent=(closed?Math.round(delivered.length/closed*100):0)+"%";el("profit-revenue").textContent=money(revenue);el("profit-cost").textContent="− "+money(cost);el("profit-delivery").textContent="− "+money(delivery);el("profit-net").textContent=money(net);el("expense-products").textContent=money(cost);el("expense-delivery").textContent=money(delivery);el("expense-total").textContent=money(cost+delivery);renderStatusBars();renderCustomers();renderActivity()}
      function renderStatusBars(){var counts={};Object.keys(statusLabels).forEach(function(key){counts[key]=orders.filter(function(o){return o.status===key}).length});var max=Math.max(1,orders.length);el("status-total").textContent=orders.length+" طلب";el("status-bars").innerHTML=Object.keys(statusLabels).map(function(key){var count=counts[key];return '<div class="status-row"><span class="status-name">'+statusLabels[key]+'</span><div class="progress"><span class="'+statusColors[key]+'" style="width:'+(count/max*100)+'%"></span></div><span class="status-count">'+count+"</span></div>"}).join("")}
      function nextStatuses(status){var map={awaiting_confirmation:["cancelled"],confirmed:["processing","cancelled"],processing:["shipped","cancelled"],shipped:["delivered"],delivered:[],cancelled:[]};return map[status]||[]}
      function renderOrders(){
        var root=el("orders");
        if(!orders.length){root.innerHTML='<div class="empty">لا توجد طلبات بعد. أضف طلباً تجريبياً أعلاه.</div>';return}
        root.innerHTML=orders.slice().reverse().map(function(o){
          var options=nextStatuses(o.status).map(function(s){return '<option value="'+s+'">'+statusLabels[s]+"</option>"}).join("");
          var action=options?'<select aria-label="تغيير حالة الطلب" data-status="'+esc(o.id)+'"><option value="">تغيير الحالة…</option>'+options+"</select>":"";
          var confirm=o.status==="awaiting_confirmation"?'<button class="button secondary" data-confirm="'+esc(o.id)+'">تأكيد</button>':"";
          var source=o.source==="youcan"?' <span class="badge">مستورد من YouCan · '+esc(o.externalId||"")+"</span>":"";
          var conflict="";
          if(o.statusConflict)conflict+='<div class="order-meta"><strong>تعارض حالة:</strong> المحلية '+esc(statusLabels[o.status]||o.status)+' · المقترحة من YouCan '+esc(statusLabels[o.suggestedStatus]||o.suggestedStatus||"غير محددة")+"</div>";
          if(o.dataConflict&&o.externalSnapshot)conflict+='<div class="order-meta"><strong>تغيرت بيانات الطلب في YouCan:</strong> '+esc(o.externalSnapshot.customerName)+' · '+money(o.externalSnapshot.totalMad)+' · '+esc(o.externalSnapshot.address)+"</div>";
          if(o.statusConflict||o.dataConflict)conflict+='<div class="order-meta"><button class="button secondary" type="button" data-resolve="'+esc(o.id)+'">الإبقاء على بيانات وحالة Morocco COD</button></div>';
          var details=o.source==="youcan"?'<div class="order-meta">'+(o.city?"المدينة: "+esc(o.city)+" · ":"")+'الشحن: '+money(o.shippingMad||0)+(o.paymentMethod?" · الدفع: "+esc(o.paymentMethod):"")+(o.externalStatus&&o.externalStatus.shipping?" · حالة الشحن في YouCan: "+esc(o.externalStatus.shipping):"")+"</div>":"";
          return '<div class="order"><div><div class="order-title">'+esc(o.customerName)+' · '+esc(o.productName)+' × '+o.quantity+source+'</div><div class="order-meta">'+esc(o.phone)+' · '+esc(o.address)+'<br>'+money(o.totalMad)+' · '+esc(o.id.slice(0,8))+' <span class="badge '+o.status+'">'+statusLabels[o.status]+"</span></div>"+details+conflict+"</div><div class=\"order-actions\">"+confirm+action+"</div></div>"
        }).join("")
      }
      function renderCustomers(){var customers={};orders.forEach(function(o){if(!customers[o.phone])customers[o.phone]={name:o.customerName,phone:o.phone,count:0,total:0};customers[o.phone].count++;customers[o.phone].total+=o.totalMad});var list=Object.keys(customers).map(function(phone){return customers[phone]});el("customer-count").textContent=list.length+" زبون";el("customers").innerHTML=list.length?list.map(function(c){return "<tr><td>"+esc(c.name)+"</td><td>"+esc(c.phone)+"</td><td>"+c.count+"</td><td>"+money(c.total)+"</td></tr>"}).join(""):'<tr><td colspan="4" class="empty">لا توجد بيانات بعد</td></tr>'}
      function renderProducts(){el("products").innerHTML=products.length?products.map(function(p){var stockText=p.stock>0?"المخزون: "+p.stock+" قطعة":"نفد من المخزون";return '<div class="product-card"><strong>'+esc(p.name)+'</strong><p>'+esc(p.description)+'<br><span style="color:'+(p.stock>0?"#315ca8":"#b3443e")+';font-weight:700;display:block;margin-top:6px">'+stockText+"</span></p><span>"+money(p.priceMad)+"</span></div>"}).join(""):'<div class="empty">لا توجد منتجات</div>'}
      function renderActivity(){var entries=[];orders.slice().reverse().forEach(function(o){entries.push({text:"طلب COD لـ "+o.customerName+" — "+statusLabels[o.status],time:"الحالة الحالية"})});conversations.slice().reverse().forEach(function(c){var last=c.messages[c.messages.length-1];if(last)entries.push({text:"محادثة "+c.phone+" — "+(last.role==="customer"?"رسالة واردة":last.role==="agent"?"رد موظف":"رد AI تجريبي"),time:new Date(last.sentAt).toLocaleString("ar-MA")})});el("activity").innerHTML=entries.length?entries.slice(0,12).map(function(entry){return '<div class="activity"><span>'+esc(entry.text)+'</span><time>'+esc(entry.time)+"</time></div>"}).join(""):'<div class="empty">لا يوجد نشاط بعد</div>'}
      function renderChatList(){var root=el("chat-list");if(!conversations.length){root.innerHTML='<div class="empty">لا توجد محادثات</div>';return}root.innerHTML=conversations.slice().reverse().map(function(c){var last=c.messages[c.messages.length-1];return '<div class="chat-item '+(selectedId===c.id?"active":"")+'" data-chat="'+c.id+'"><div class="chat-customer">'+esc(c.phone)+' <span class="badge">'+(c.status==="human"?"موظف":"AI")+'</span></div><div class="chat-preview">'+esc(last?last.text:"محادثة جديدة")+"</div></div>"}).join("")}
      function renderChat(){renderChatList();var conversation=conversations.find(function(c){return c.id===selectedId});var messages=el("messages");if(!conversation){el("chat-top").innerHTML="<span>اختر محادثة أو أنشئ واحدة</span>";messages.innerHTML='<div class="empty">ستظهر الرسائل وردود AI هنا</div>';el("handoff").disabled=true;el("reply-mode").disabled=true;return}el("chat-top").innerHTML="<span>"+esc(conversation.phone)+"</span><span class=\"badge\">"+(conversation.status==="human"?"تم التسليم لموظف":"AI نشط · محاكاة Claude")+"</span>";messages.innerHTML=conversation.messages.length?conversation.messages.map(function(m){return '<div class="bubble '+m.role+'">'+esc(m.text)+'<time>'+esc(new Date(m.sentAt).toLocaleString("ar-MA"))+" · "+(m.role==="customer"?"زبون · WhatsApp محاكى":m.role==="agent"?"رد الموظف":"رد AI · Claude محاكى")+"</time></div>"}).join(""):'<div class="empty">أرسل رسالة واردة تجريبية لرؤية رد AI.</div>';messages.scrollTop=messages.scrollHeight;el("handoff").disabled=conversation.status==="human";el("reply-mode").disabled=conversation.status!=="human";el("message-text").placeholder="رسالة واردة تجريبية من WhatsApp…"}
      function renderPendingRegistrations(registrations){var root=el("pending-registrations");if(!registrations.length){root.innerHTML='<div class="empty">لا توجد طلبات تنتظر الموافقة.</div>';return}root.innerHTML=registrations.map(function(account){return '<div class="order"><div><div class="order-title">'+esc(account.storeName)+' · '+esc(account.fullName)+'</div><div class="order-meta">'+esc(account.username)+' · '+esc(account.email)+' · '+esc(account.phone)+'</div></div><div class="order-actions"><button class="button" type="button" data-approve="'+esc(account.username)+'">موافقة</button><button class="button secondary" type="button" data-reject="'+esc(account.username)+'">رفض</button></div></div>'}).join("")}
      function renderYouCanStatus(data){var state=el("youcan-state"),store=el("youcan-store"),sync=data.sync;el("youcan-setup").hidden=data.configured;el("youcan-connect").hidden=!data.configured||data.connected;el("youcan-sync").hidden=!data.connected;el("youcan-retry").hidden=!data.connected||!data.pendingEvents;el("youcan-disconnect").hidden=!data.connected;state.textContent=!data.configured?"غير مضبوط":data.connected?"متصل":"غير متصل";store.textContent=data.connected?"المتجر: "+(data.store.name||data.store.slug)+" · "+data.store.domain+" · الطلبات التاريخية قبل الربط لا تُستورد.":data.configured?"اربط متجرك من حساب YouCan لمنح صلاحيات الطلبات والـWebhooks.":"الاتصال غير متاح قبل إعداد أسرار YouCan على الخادم.";var counts=sync&&sync.counts||{};["imported","updated","skipped","failed"].forEach(function(key){el("youcan-"+key).textContent=counts[key]||0});el("youcan-last-sync").textContent=sync?(sync.lastSuccessAt?"آخر مزامنة ناجحة: "+new Date(sync.lastSuccessAt).toLocaleString("ar-MA"):"لم تكتمل مزامنة ناجحة بعد"):"";var errors=sync&&sync.errors||[];el("youcan-errors").innerHTML=errors.length?errors.map(function(error){return '<div class="order"><div class="order-title">'+esc(error.message)+'</div><div class="order-meta">'+esc(error.code)+(error.externalId?" · رقم الطلب: "+esc(error.externalId):"")+" · "+esc(new Date(error.at).toLocaleString("ar-MA"))+"</div></div>"}).join(""):'<div class="empty">لا توجد أخطاء مزامنة حديثة.</div>'}
      async function loadYouCanStatus(){renderYouCanStatus(await api("/integrations/youcan/status"))}
      async function loadPendingRegistrations(){var result=await api("/auth/registrations/pending");renderPendingRegistrations(result.registrations)}
      async function refresh(){var data=await Promise.all([api("/orders"),api("/conversations")]);orders=data[0].orders;conversations=data[1].conversations;renderStats();renderOrders();renderChat()}
      async function loadStoreData(){var result=await api("/products");products=result.products;el("product").innerHTML=products.map(function(p){var disabled=p.stock<=0?" disabled aria-disabled=\"true\"":"";return '<option value="'+esc(p.id)+'"'+disabled+'>'+esc(p.name)+(p.stock<=0?" · نفد":" · "+money(p.priceMad))+(p.stock>0?" · المخزون: "+p.stock:"")+"</option>"}).join("");renderProducts();updateTotal();await Promise.all([refresh(),loadYouCanStatus()])}
      async function init(){var session=await api("/auth/session"),selector=el("store-switcher");if(session.role==="owner"){var result=await api("/auth/stores");selector.innerHTML=result.stores.map(function(store){return '<option value="'+esc(store.username)+'">'+esc(store.storeName||store.username)+'</option>'}).join("");selector.hidden=false;selectedStoreKey=session.username;selector.value=selectedStoreKey;el("registrations-nav").hidden=false;el("owner-registrations").hidden=false;await loadPendingRegistrations()}else{selector.hidden=true;selectedStoreKey=null;el("registrations-nav").hidden=true;el("owner-registrations").hidden=true}await loadStoreData();var resultCode=new URLSearchParams(window.location.search).get("youcan"),callbackMessages={connected:"تم ربط متجر YouCan.",denied:"تم إلغاء تفويض YouCan.",failed:"تعذر إكمال تفويض YouCan. راجع إعداد التطبيق.","disconnect-first":"افصل المتجر الحالي قبل ربط متجر آخر.","already-linked":"هذا المتجر مرتبط بحساب آخر."};if(resultCode&&callbackMessages[resultCode])notify(callbackMessages[resultCode],resultCode!=="connected")}
      el("menu-toggle").addEventListener("click",function(){el("sidebar").classList.toggle("open")});el("sidebar").addEventListener("click",function(event){if(event.target.closest("a"))el("sidebar").classList.remove("open")});
      document.querySelectorAll(".nav a").forEach(function(link){link.addEventListener("click",function(){document.querySelectorAll(".nav a").forEach(function(item){item.classList.remove("active")});link.classList.add("active")})});
      el("product").addEventListener("change",updateTotal);el("quantity").addEventListener("input",updateTotal);
      el("store-switcher").addEventListener("change",function(event){selectedStoreKey=event.currentTarget.value;loadStoreData().catch(function(error){notify(error.message,true)})});
      el("refresh-registrations").addEventListener("click",function(){loadPendingRegistrations().catch(function(error){notify(error.message,true)})});
      el("pending-registrations").addEventListener("click",async function(event){var approve=event.target.closest("[data-approve]"),reject=event.target.closest("[data-reject]"),button=approve||reject;if(!button)return;var approving=!!approve,username=button.dataset[approving?"approve":"reject"];try{await api("/auth/registrations/"+(approving?"approve":"reject"),{method:"POST",body:JSON.stringify({username:username})});await loadPendingRegistrations();notify(approving?"تمت الموافقة على الحساب.":"تم رفض طلب الحساب.")}catch(error){notify(error.message,true)}});
      el("order-form").addEventListener("submit",async function(event){event.preventDefault();var form=new FormData(event.currentTarget);try{await api("/orders",{method:"POST",body:JSON.stringify({customerName:form.get("customerName"),phone:form.get("phone"),productId:form.get("productId"),quantity:Number(form.get("quantity")),address:form.get("address")})});event.currentTarget.reset();el("quantity").value="1";updateTotal();await refresh();notify("تم إنشاء الطلب وهو بانتظار التأكيد.")}catch(error){notify(error.message,true)}});
      el("refresh-orders").addEventListener("click",function(){refresh().catch(function(error){notify(error.message,true)})});
      el("youcan-connect").addEventListener("click",async function(){try{var result=await api("/integrations/youcan/connect",{method:"POST"});window.location.assign(result.authorizationUrl)}catch(error){notify(error.message,true)}});
      el("youcan-sync").addEventListener("click",async function(event){var button=event.currentTarget;button.disabled=true;try{var result=await api("/integrations/youcan/sync",{method:"POST"});await loadStoreData();notify("اكتملت المزامنة: "+result.sync.counts.imported+" طلب جديد.")}catch(error){await loadYouCanStatus().catch(function(){});notify(error.message,true)}finally{button.disabled=false}});
      el("youcan-retry").addEventListener("click",async function(){try{var result=await api("/integrations/youcan/retry",{method:"POST"});await loadYouCanStatus();notify(result.queued?"تمت جدولة إعادة المحاولة.":"لا توجد أحداث متعثرة لإعادتها.")}catch(error){notify(error.message,true)}});
      el("youcan-disconnect").addEventListener("click",async function(){if(!window.confirm("هل تريد فصل متجر YouCan؟ ستبقى الطلبات المستوردة محفوظة."))return;try{await api("/integrations/youcan/disconnect",{method:"POST"});await loadYouCanStatus();notify("تم فصل المتجر مع الاحتفاظ بالطلبات.")}catch(error){notify(error.message,true)}});
      el("orders").addEventListener("click",async function(event){var confirmButton=event.target.closest("[data-confirm]"),resolveButton=event.target.closest("[data-resolve]");try{if(confirmButton){await api("/orders/"+confirmButton.dataset.confirm+"/confirm",{method:"POST",body:JSON.stringify({confirmed:true})});await refresh();notify("تم تأكيد الطلب.");return}if(resolveButton){await api("/orders/"+resolveButton.dataset.resolve+"/sync-conflict/resolve",{method:"POST",body:JSON.stringify({resolution:"keep_local"})});await refresh();notify("تم الإبقاء على الحالة المحلية.")}}catch(error){notify(error.message,true)}});
      el("orders").addEventListener("change",async function(event){var select=event.target.closest("[data-status]");if(!select||!select.value)return;try{await api("/orders/"+select.dataset.status+"/status",{method:"PATCH",body:JSON.stringify({status:select.value})});await refresh();notify("تم تحديث حالة الطلب.")}catch(error){notify(error.message,true)}});
      el("conversation-form").addEventListener("submit",async function(event){event.preventDefault();try{var data=await api("/conversations",{method:"POST",body:JSON.stringify({phone:el("new-chat-phone").value})});el("new-chat-phone").value="";selectedId=data.conversation.id;await refresh();notify("تم فتح محادثة تجريبية.")}catch(error){notify(error.message,true)}});
      el("chat-list").addEventListener("click",function(event){var item=event.target.closest("[data-chat]");if(item){selectedId=item.dataset.chat;renderChat()}});
      el("message-form").addEventListener("submit",async function(event){event.preventDefault();if(!selectedId){notify("أنشئ أو اختر محادثة أولاً.",true);return}try{var agentReply=event.currentTarget.dataset.mode==="agent";await api("/conversations/"+selectedId+(agentReply?"/replies":"/messages"),{method:"POST",body:JSON.stringify({text:el("message-text").value})});el("message-text").value="";event.currentTarget.dataset.mode="";await refresh()}catch(error){notify(error.message,true)}});
      el("handoff").addEventListener("click",async function(){if(!selectedId)return;try{await api("/conversations/"+selectedId+"/handoff",{method:"POST",body:JSON.stringify({reason:"تحويل يدوي من لوحة الإدارة المحلية"})});await refresh();notify("تم تسليم المحادثة إلى موظف.")}catch(error){notify(error.message,true)}});
      el("reply-mode").addEventListener("click",function(){el("message-text").placeholder="اكتب رد الموظف…";el("message-form").dataset.mode="agent";el("message-text").focus()});
      function enterDashboard(form){document.body.classList.add("authenticated");form.reset();init().catch(function(error){notify("تعذر تحميل اللوحة: "+error.message,true)})}
      el("login-form").addEventListener("submit",async function(event){event.preventDefault();el("login-error").textContent="";var form=new FormData(event.currentTarget);try{await api("/auth/login",{method:"POST",body:JSON.stringify({username:form.get("username"),password:form.get("password")})});enterDashboard(event.currentTarget)}catch(error){el("login-error").textContent=error.message}});
      el("register-form").addEventListener("submit",async function(event){event.preventDefault();el("register-error").textContent="";var form=new FormData(event.currentTarget);try{var password=String(form.get("password")||"");if(password!==form.get("passwordConfirm")){el("register-error").textContent="كلمتا المرور غير متطابقتين.";return}var result=await api("/auth/registration",{method:"POST",body:JSON.stringify({fullName:form.get("fullName"),email:form.get("email"),phone:form.get("phone"),storeName:form.get("storeName"),username:form.get("username"),password:password})});if(result.authenticated){notify("تم إنشاء حساب مالك الموقع.");enterDashboard(event.currentTarget)}else{event.currentTarget.reset();event.currentTarget.hidden=true;el("login-form").hidden=false;el("login-error").textContent="تم إرسال طلب الحساب. يمكنك تسجيل الدخول بعد موافقة مالك الموقع.";el("login-username").focus()}}catch(error){el("register-error").textContent=error.message}});
      el("show-register").addEventListener("click",function(){el("login-form").hidden=true;el("register-form").hidden=false;el("register-username").focus()});
      el("show-login").addEventListener("click",function(){el("register-form").reset();el("register-form").hidden=true;el("login-form").hidden=false;el("login-username").focus()});
      el("logout").addEventListener("click",async function(){try{await api("/auth/logout",{method:"POST"});document.body.classList.remove("authenticated");selectedStoreKey=null;el("store-switcher").hidden=true;el("login-password").value="";el("login-username").focus()}catch(error){notify(error.message,true)}});
      function setServerStatus(ok){var chip=el("login-server-status");chip.classList.toggle("ok",ok);chip.classList.toggle("down",!ok);chip.lastElementChild.textContent=ok?"الخادم متصل":"الخادم غير متاح حالياً"}
      api("/auth/setup").then(function(result){setServerStatus(true);el("login-form").hidden=result.setupRequired;el("register-form").hidden=!result.setupRequired;el("registration-help").textContent=result.setupRequired?"هذا أول حساب، وسيصبح مالك الموقع. الحسابات التالية تحتاج موافقته.":"بعد إرسال الطلب، ينتظر الحساب موافقة مالك الموقع."; (result.setupRequired?el("register-username"):el("login-username")).focus()}).catch(function(error){setServerStatus(false);el("login-error").textContent="تعذر الاتصال بالخادم: "+error.message});
    })();
  </script>
</body>
</html>`;
