import { useEffect, useState } from 'react';
import { TermsView } from './components/TermsView';
import { RegisterView } from './components/RegisterView';
import { LoginView } from './components/LoginView';
import { PortalView } from './components/PortalView';
import { EditorView } from './components/EditorView';
import { CatalogView } from './components/CatalogView';
import {
  EditorAccount,
  ProductItem,
  SiteConfig,
  applyThemeToDocument,
  clearEditorSession,
  getActiveEditorEmail,
  loadEditorAccount,
  loadSiteConfig,
  normalizeSiteConfig,
  resetSiteConfig,
  saveSiteConfig,
} from './data/siteConfig';
import {
  OrderRequest,
  UserAccount,
  generateOrderCode,
  getActiveSessionEmail,
  getTermsAcceptedTimestamp,
  loadAccounts,
  saveAccounts,
  saveTermsAcceptedTimestamp,
  setActiveSessionEmail,
} from './utils/storage';
import {
  apiFetchCurrentUser,
  apiUpdateCurrentUser,
  fetchRemoteSiteConfig,
  getAdminToken,
  getUserToken,
  saveRemoteAccounts,
  saveRemoteSiteConfig,
  setAdminTokenStored,
  setUserToken,
} from './services/api';

import {
  buildDemoClientConfig,
  clearDemoClientSession,
  isDemoClientActive,
  loadDemoClientAccount,
  resetDemoClientSession,
  saveDemoClientAccount,
  startDemoClientSession,
} from './data/demoClientData';

type RouteView = 'terminos' | 'registro' | 'login' | 'catalogo' | 'portal' | 'demo-cliente' | 'editor';

function resolveRouteFromHash(hasSession: boolean, hasDemoClient = false): RouteView {
  const hash = window.location.hash.replace(/^#/, '').toLowerCase();
  if (hash === 'editor') return 'editor';
  if (hash === 'demo-cliente' && hasDemoClient) return 'demo-cliente';
  if (hash === 'catalogo') return 'catalogo';
  if (hash === 'login') return 'login';
  if (hash === 'registro') return 'registro';
  if (hash === 'portal' && hasSession) return 'portal';
  return 'terminos';
}

export default function App() {
  const [siteConfig, setSiteConfig] = useState<SiteConfig>(() => loadSiteConfig());
  const [accounts, setAccounts] = useState<UserAccount[]>(() => loadAccounts());
  const [editorAccount, setEditorAccount] = useState<EditorAccount | null>(() => {
    if (!getAdminToken()) return null;
    const activeEmail = getActiveEditorEmail();
    if (!activeEmail) return null;
    const saved = loadEditorAccount();
    return saved && saved.email === activeEmail ? saved : { name: 'Administrador', email: activeEmail, passwordHash: '', createdAt: '' };
  });

  const [account, setAccount] = useState<UserAccount | null>(() => {
    const email = getActiveSessionEmail();
    if (!email) return null;
    const found = loadAccounts().find((acc) => acc.email.toLowerCase() === email.toLowerCase());
    return found ?? null;
  });

  const [termsAcceptedAt, setTermsAcceptedAt] = useState<string | null>(() =>
    getTermsAcceptedTimestamp()
  );

  // Separate simulated customer role (`demo_client`) — stored ONLY in sessionStorage (`domodachi_demo_client_*`)
  const [demoClientAccount, setDemoClientAccount] = useState<UserAccount | null>(() =>
    isDemoClientActive() ? loadDemoClientAccount() : null
  );

  const [view, setView] = useState<RouteView>(() => {
    const email = getActiveSessionEmail();
    const hasSession = Boolean(
      email && loadAccounts().some((acc) => acc.email.toLowerCase() === email.toLowerCase())
    );
    const hasDemo = isDemoClientActive();
    const hash = window.location.hash.replace(/^#/, '').toLowerCase();
    if (!hash && hasSession) return 'portal';
    return resolveRouteFromHash(hasSession, hasDemo);
  });

  const navigate = (next: RouteView) => {
    setView(next);
    const targetHash = `#${next}`;
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
  };

  useEffect(() => {
    applyThemeToDocument(siteConfig.theme);
  }, [siteConfig.theme]);

  // Hydrate public site config from server (Netlify Blobs) so all visitors see live updates
  useEffect(() => {
    let active = true;
    fetchRemoteSiteConfig().then((remote) => {
      if (!active || !remote) return;
      const normalized = normalizeSiteConfig(remote);
      setSiteConfig(normalized);
      saveSiteConfig(normalized);
      applyThemeToDocument(normalized.theme);
    });
    return () => {
      active = false;
    };
  }, []);

  // Hydrate logged-in customer from server if a user session token exists
  useEffect(() => {
    const token = getUserToken();
    if (!token) return;
    let active = true;
    apiFetchCurrentUser(token).then((remoteUser) => {
      if (!active) return;
      if (!remoteUser) {
        setUserToken(null);
        return;
      }
      setAccount(remoteUser);
      setActiveSessionEmail(remoteUser.email);
      const existing = loadAccounts();
      const hasIt = existing.some((a) => a.id === remoteUser.id);
      const next = hasIt
        ? existing.map((a) => (a.id === remoteUser.id ? remoteUser : a))
        : [...existing, remoteUser];
      setAccounts(next);
      saveAccounts(next);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleHashChange = () => {
      const next = resolveRouteFromHash(Boolean(account), Boolean(demoClientAccount));
      setView(next);
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [account, demoClientAccount]);

  useEffect(() => {
    const titles: Record<RouteView, string> = {
      terminos: `Términos y Condiciones — ${siteConfig.brandName}`,
      registro: `Registro de cuenta — ${siteConfig.brandName}`,
      login: `Iniciar sesión — ${siteConfig.brandName}`,
      catalogo: `Catálogo — ${siteConfig.brandName}`,
      portal: `Mi cuenta — ${siteConfig.brandName}`,
      'demo-cliente': `Modo prueba Cliente — ${siteConfig.brandName}`,
      editor: `Modo editor — ${siteConfig.brandName}`,
    };
    document.title = titles[view];
  }, [view, siteConfig.brandName]);

  const handleAcceptTerms = () => {
    const now = new Date().toISOString();
    setTermsAcceptedAt(now);
    saveTermsAcceptedTimestamp(now);
    navigate('registro');
  };

  const handleAuthSuccess = (signedInAccount: UserAccount) => {
    const existing = loadAccounts();
    const hasIt = existing.some((a) => a.id === signedInAccount.id);
    const nextAll = hasIt
      ? existing.map((a) => (a.id === signedInAccount.id ? signedInAccount : a))
      : [...existing, signedInAccount];
    saveAccounts(nextAll);
    setAccounts(nextAll);
    setAccount(signedInAccount);
    navigate('portal');
  };

  const handleUpdateAccount = (updated: UserAccount) => {
    setAccount(updated);
    const existing = loadAccounts();
    const hasIt = existing.some((acc) => acc.id === updated.id);
    const nextAll = hasIt
      ? existing.map((acc) => (acc.id === updated.id ? updated : acc))
      : [...existing, updated];
    setAccounts(nextAll);
    saveAccounts(nextAll);

    const userToken = getUserToken();
    if (userToken) {
      apiUpdateCurrentUser(
        {
          orders: updated.orders,
          fullName: updated.fullName,
          whatsapp: updated.whatsapp,
          socialHandle: updated.socialHandle,
          savedAddresses: updated.savedAddresses,
        },
        userToken
      ).then((res) => {
        if (res.ok && res.user) {
          setAccount(res.user);
        }
      });
    }
  };

  const handleAccountsHydrated = (remoteAccounts: UserAccount[]) => {
    setAccounts(remoteAccounts);
    saveAccounts(remoteAccounts);
    if (account) {
      const updatedCurrent = remoteAccounts.find((acc) => acc.id === account.id) ?? null;
      if (updatedCurrent) {
        setAccount(updatedCurrent);
      }
    }
  };

  const handleUpdateAccountsFromEditor = (nextAll: UserAccount[]) => {
    setAccounts(nextAll);
    saveAccounts(nextAll);
    if (account) {
      const updatedCurrent = nextAll.find((acc) => acc.id === account.id) ?? null;
      setAccount(updatedCurrent);
      if (!updatedCurrent) {
        setActiveSessionEmail(null);
      }
    }
    const adminToken = getAdminToken();
    if (adminToken) {
      saveRemoteAccounts(nextAll, adminToken);
    }
  };

  const handleRequestFromPublicCatalog = (product: ProductItem) => {
    if (!account) {
      navigate('terminos');
      return;
    }
    const newOrder: OrderRequest = {
      id: `ord_${Date.now()}`,
      masterlistCode: generateOrderCode(),
      productName: product.title,
      store: product.store,
      productUrl: product.externalUrl,
      quantity: 1,
      estimatedMxn: product.priceMxn,
      paymentMode: 'apartado',
      status: 'pendiente',
      notes: product.deadline
        ? `Solicitado desde catálogo · Cierre ${product.deadline}`
        : 'Solicitado desde catálogo',
      createdAt: new Date().toISOString(),
    };
    handleUpdateAccount({
      ...account,
      orders: [newOrder, ...account.orders],
    });
    navigate('portal');
  };

  const handleCheckoutCart = (
    items: { product: ProductItem; quantity: number }[],
    paymentMode: 'completo' | 'apartado'
  ) => {
    if (!account) {
      navigate('terminos');
      return;
    }
    const now = Date.now();
    const newOrders: OrderRequest[] = items.map(({ product, quantity }, idx) => ({
      id: `ord_${now}_${idx}`,
      masterlistCode: generateOrderCode(),
      productName: product.title,
      store: product.store,
      productUrl: product.externalUrl,
      quantity,
      estimatedMxn: product.priceMxn * quantity,
      paymentMode,
      status: 'pendiente',
      notes: product.deadline
        ? `Pedido desde carrito · Cierre ${product.deadline}`
        : 'Pedido desde carrito',
      createdAt: new Date(now + idx).toISOString(),
    }));
    handleUpdateAccount({
      ...account,
      orders: [...newOrders, ...account.orders],
    });
    navigate('portal');
  };

  const handleSaveConfig = (next: SiteConfig) => {
    setSiteConfig(next);
    saveSiteConfig(next);
    applyThemeToDocument(next.theme);
    const adminToken = getAdminToken();
    if (adminToken) {
      saveRemoteSiteConfig(next, adminToken);
    }
  };

  const handleResetConfig = () => {
    const fresh = resetSiteConfig();
    setSiteConfig(fresh);
    applyThemeToDocument(fresh.theme);
    const adminToken = getAdminToken();
    if (adminToken) {
      saveRemoteSiteConfig(fresh, adminToken);
    }
    return fresh;
  };

  const handleEditorSignOut = () => {
    clearEditorSession();
    setAdminTokenStored(null);
    setEditorAccount(null);
  };

  const handleSignOut = () => {
    setActiveSessionEmail(null);
    setUserToken(null);
    setAccount(null);
    navigate('login');
  };

  const handleOpenDemoClient = () => {
    const demoAcc = startDemoClientSession(siteConfig.termsVersion);
    setDemoClientAccount(demoAcc);
    navigate('demo-cliente');
  };

  const handleUpdateDemoClient = (updated: UserAccount) => {
    setDemoClientAccount(updated);
    saveDemoClientAccount(updated);
  };

  const handleResetDemoClient = () => {
    const fresh = resetDemoClientSession(siteConfig.termsVersion);
    setDemoClientAccount(fresh);
  };

  const handleExitDemoClient = () => {
    clearDemoClientSession();
    setDemoClientAccount(null);
    navigate('terminos');
  };

  if (view === 'editor') {
    return (
      <EditorView
        config={siteConfig}
        accounts={accounts}
        editorAccount={editorAccount}
        onEditorAuthenticated={(ed) => setEditorAccount(ed)}
        onEditorSignOut={handleEditorSignOut}
        onSaveConfig={handleSaveConfig}
        onResetConfig={handleResetConfig}
        onUpdateAccounts={handleUpdateAccountsFromEditor}
        onAccountsHydrated={handleAccountsHydrated}
        onViewCatalog={() => navigate('catalogo')}
        onExit={() => navigate(account ? 'portal' : 'terminos')}
      />
    );
  }

  if (view === 'catalogo') {
    return (
      <CatalogView
        config={siteConfig}
        isSignedIn={Boolean(account)}
        onRequestProduct={handleRequestFromPublicCatalog}
        onCheckoutCart={handleCheckoutCart}
        onBackToTerms={() => navigate('terminos')}
        onGoToLogin={() => navigate('login')}
        onGoToPortal={() => navigate('portal')}
        onOpenEditor={() => navigate('editor')}
      />
    );
  }

  if (view === 'demo-cliente' && demoClientAccount) {
    return (
      <PortalView
        config={buildDemoClientConfig(siteConfig)}
        account={demoClientAccount}
        isDemoClient={true}
        onResetDemoClient={handleResetDemoClient}
        onExitDemoClient={handleExitDemoClient}
        onUpdateAccount={handleUpdateDemoClient}
        onOpenEditor={() => navigate('editor')}
        onSignOut={handleExitDemoClient}
      />
    );
  }

  if (view === 'portal' && account) {
    return (
      <PortalView
        config={siteConfig}
        account={account}
        onUpdateAccount={handleUpdateAccount}
        onOpenEditor={() => navigate('editor')}
        onSignOut={handleSignOut}
      />
    );
  }

  if (view === 'registro') {
    const acceptedIso = termsAcceptedAt ?? new Date().toISOString();
    return (
      <RegisterView
        config={siteConfig}
        termsAcceptedAt={acceptedIso}
        onBackToTerms={() => navigate('terminos')}
        onGoToLogin={() => navigate('login')}
        onOpenEditor={() => navigate('editor')}
        onRegistered={handleAuthSuccess}
      />
    );
  }

  if (view === 'login') {
    return (
      <LoginView
        config={siteConfig}
        onGoToTerms={() => navigate('terminos')}
        onOpenDemoClient={handleOpenDemoClient}
        onOpenEditor={() => navigate('editor')}
        onLoggedIn={handleAuthSuccess}
      />
    );
  }

  return (
    <TermsView
      config={siteConfig}
      initialAccepted={true}
      onAcceptAndContinue={handleAcceptTerms}
      onGoToLogin={() => navigate('login')}
      onOpenCatalog={() => navigate('catalogo')}
      onOpenDemoClient={handleOpenDemoClient}
      onOpenEditor={() => navigate('editor')}
    />
  );
}
