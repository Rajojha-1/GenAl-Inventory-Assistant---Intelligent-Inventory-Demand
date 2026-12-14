'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ClipboardList,
  Copy,
  DatabaseZap,
  Download,
  FileText,
  LogOut,
  Mail,
  Search,
  ShieldCheck,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  clearStoredUser,
  createPurchaseOrder,
  draftSupplierEmail,
  fetchAuditLogs,
  fetchDailyBrief,
  fetchForecast,
  fetchInventory,
  fetchOverview,
  fetchPurchaseOrders,
  formatINR,
  formatIST,
  getStoredUser,
  updatePurchaseOrderStatus,
  uploadCsvFile,
} from '../../lib/api';
import ChatPanel from '../../components/ChatPanel';
import ForecastPanel from '../../components/ForecastPanel';

const STATUS_BADGES = {
  critical: 'bg-red-500/10 text-red-400 border-red-500/30',
  warning: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
  healthy: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
  overstock: 'bg-sky-500/10 text-sky-400 border-sky-500/30',
};

const ROLE_BADGE_STYLE = {
  admin: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  planner: 'bg-teal-500/15 text-teal-300 border-teal-500/35',
  viewer: 'bg-slate-700/40 text-slate-300 border-slate-600/50',
};

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [tab, setTab] = useState('dashboard');
  const [horizon, setHorizon] = useState(14);
  const [statusFilter, setStatusFilter] = useState('all');
  const [warehouseFilter, setWarehouseFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [overview, setOverview] = useState(null);
  const [inventory, setInventory] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [selectedSku, setSelectedSku] = useState('SKU-101');
  const [forecast, setForecast] = useState(null);
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [csvResult, setCsvResult] = useState(null);

  const [brief, setBrief] = useState(null);
  const [briefLoading, setBriefLoading] = useState(false);

  const [emailModal, setEmailModal] = useState(null);
  const [emailLoadingId, setEmailLoadingId] = useState(null);

  const [auditLogs, setAuditLogs] = useState([]);
  const [auditError, setAuditError] = useState('');

  const [toast, setToast] = useState('');

  const role = user?.role || 'viewer';

  function showToast(msg) {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  }

  useEffect(() => {
    const stored = getStoredUser();
    if (!stored) {
      router.replace('/login');
      return;
    }
    setUser(stored);
    setAuthChecked(true);
  }, [router]);

  async function loadAll() {
    try {
      const [ov, inv, pos] = await Promise.all([
        fetchOverview(horizon),
        fetchInventory('all', 'all', horizon),
        fetchPurchaseOrders(),
      ]);
      setOverview(ov);
      setInventory(inv.items || []);
      setWarehouses(inv.warehouses || []);
      setPurchaseOrders(pos.items || []);
    } catch (err) {
      showToast(err.message);
    }
  }

  async function loadSkuForecast(sku) {
    try {
      const fc = await fetchForecast(sku, horizon);
      setForecast(fc);
    } catch (err) {
      showToast(err.message);
    }
  }

  async function loadAudit(activeRole) {
    setAuditError('');
    try {
      const res = await fetchAuditLogs(activeRole);
      setAuditLogs(res.items || []);
    } catch (err) {
      setAuditLogs([]);
      setAuditError(err.message);
    }
  }

  useEffect(() => {
    if (!authChecked) return;
    loadAll();
  }, [authChecked, horizon]);

  const filteredInventory = inventory.filter((item) => {
    if (statusFilter !== 'all' && item.status !== statusFilter) return false;
    if (warehouseFilter !== 'all' && item.warehouse !== warehouseFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const match =
        item.sku.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      if (!match) return false;
    }
    return true;
  });

  useEffect(() => {
    if (!authChecked || !selectedSku) return;
    loadSkuForecast(selectedSku);
  }, [authChecked, selectedSku, horizon]);

  useEffect(() => {
    if (authChecked && tab === 'audit') {
      loadAudit(role);
    }
  }, [authChecked, tab, role]);

  function handleSignOut() {
    clearStoredUser();
    router.push('/login');
  }

  async function handleDraftPO(sku, quantity, reason) {
    try {
      const po = await createPurchaseOrder(sku, quantity, reason, role);
      showToast(`Drafted PO #${po.id} for ${po.sku} (${po.quantity} units)`);
      loadAll();
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handlePOStatus(id, status) {
    try {
      await updatePurchaseOrderStatus(id, status, role);
      showToast(`PO #${id} marked as ${status}`);
      loadAll();
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleGenerateBrief() {
    setBriefLoading(true);
    try {
      const data = await fetchDailyBrief(horizon);
      setBrief(data);
    } catch (err) {
      showToast(err.message);
    } finally {
      setBriefLoading(false);
    }
  }

  function handleExportReorderCsv() {
    const rows = inventory.filter((i) => i.recommended_reorder_qty > 0);
    if (rows.length === 0) {
      showToast('No items currently require reordering.');
      return;
    }
    const header = [
      'sku',
      'name',
      'warehouse',
      'status',
      'current_stock',
      'days_of_supply',
      'recommended_reorder_qty',
      'estimated_reorder_cost',
      'supplier_name',
    ].join(',');
    const lines = rows.map((r) =>
      [
        r.sku,
        `"${r.name.replace(/"/g, '""')}"`,
        r.warehouse,
        r.status,
        r.current_stock,
        r.days_of_supply,
        r.recommended_reorder_qty,
        r.estimated_reorder_cost,
        `"${r.supplier_name.replace(/"/g, '""')}"`,
      ].join(',')
    );
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reorder-plan-${horizon}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handlePreviewEmail(poId) {
    setEmailLoadingId(poId);
    try {
      const data = await draftSupplierEmail(poId);
      setEmailModal(data);
    } catch (err) {
      showToast(err.message);
    } finally {
      setEmailLoadingId(null);
    }
  }

  async function handleCsvUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await uploadCsvFile(file, role);
      setCsvResult(res);
      showToast(`Ingested ${res.rows_ingested} rows (${res.rows_cleaned} cleaned)`);
      loadAll();
      if (selectedSku) loadSkuForecast(selectedSku);
    } catch (err) {
      showToast(err.message);
    }
  }

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#070b13] flex items-center justify-center text-xs text-slate-400">
        Loading workspace...
      </div>
    );
  }

  const initials = (user?.full_name || 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[232px_1fr_400px] min-h-screen bg-[#070b13]">
      {/* Left Navigation */}
      <aside className="bg-[#0d1320] border-r border-slate-800/90 p-4 flex flex-col gap-5">
        <Link href="/" className="px-2 pt-1 flex items-center gap-2">
          <span className="w-2 h-2 rounded-sm bg-teal-400" />
          <span className="text-sm font-semibold text-slate-100 tracking-tight">
            Inventory Assistant
          </span>
        </Link>

        <nav className="flex flex-col gap-1">
          <button
            onClick={() => setTab('dashboard')}
            className={`flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs font-medium transition ${
              tab === 'dashboard'
                ? 'bg-slate-800/90 text-teal-400'
                : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
            }`}
          >
            <TrendingUp size={15} />
            Demand &amp; Stock
          </button>

          <button
            onClick={() => setTab('orders')}
            className={`flex items-center justify-between px-2.5 py-2 rounded-md text-xs font-medium transition ${
              tab === 'orders'
                ? 'bg-slate-800/90 text-teal-400'
                : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <ClipboardList size={15} />
              Purchase Orders
            </span>
            {purchaseOrders.length > 0 && (
              <span className="text-[11px] tabular-nums text-slate-400">
                {purchaseOrders.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setTab('pipeline')}
            className={`flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs font-medium transition ${
              tab === 'pipeline'
                ? 'bg-slate-800/90 text-teal-400'
                : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
            }`}
          >
            <DatabaseZap size={15} />
            CSV Pipeline
          </button>

          <button
            onClick={() => setTab('audit')}
            className={`flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs font-medium transition ${
              tab === 'audit'
                ? 'bg-slate-800/90 text-teal-400'
                : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
            }`}
          >
            <ShieldCheck size={15} />
            Audit Log
          </button>

          <Link
            href="/architecture"
            className="flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs font-medium text-slate-400 hover:bg-slate-900 hover:text-slate-200 transition"
          >
            <FileText size={15} />
            Architecture
          </Link>
        </nav>

        {/* Signed-in User Card (role comes strictly from login) */}
        <div className="mt-auto border-t border-slate-800/90 pt-4">
          <div className="bg-[#070b13] border border-slate-800 rounded-lg p-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-xs font-semibold text-teal-300">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-slate-100 truncate">
                  {user?.full_name}
                </div>
                <div className="text-[11px] text-slate-500 truncate">{user?.title}</div>
              </div>
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-2">
              <span
                className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded border ${
                  ROLE_BADGE_STYLE[role] || ROLE_BADGE_STYLE.viewer
                }`}
              >
                {role}
              </span>
              <button
                onClick={handleSignOut}
                className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200 transition"
              >
                <LogOut size={12} />
                Switch
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <main className="p-6 overflow-y-auto xl:max-h-screen">
        <header className="flex flex-wrap justify-between items-center gap-4 mb-5">
          <div>
            <h1 className="text-lg font-semibold text-slate-100">
              Inventory &amp; Demand Planning
            </h1>
            {overview && (
              <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                {overview.total_skus} SKUs · {horizon}-day forecast horizon
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleGenerateBrief}
              disabled={briefLoading}
              className="inline-flex items-center gap-1.5 bg-[#0d1320] hover:bg-slate-800 border border-slate-800 text-slate-200 px-3 py-1.5 rounded-md text-xs transition"
            >
              <FileText size={13} className="text-amber-400" />
              {briefLoading ? 'Generating...' : 'Daily Brief'}
            </button>

            <button
              onClick={handleExportReorderCsv}
              className="inline-flex items-center gap-1.5 bg-[#0d1320] hover:bg-slate-800 border border-slate-800 text-slate-200 px-3 py-1.5 rounded-md text-xs transition"
            >
              <Download size={13} className="text-slate-400" />
              Export Reorder CSV
            </button>

            <div className="inline-flex bg-[#0d1320] border border-slate-800 rounded-md p-0.5">
              {[14, 30].map((h) => (
                <button
                  key={h}
                  onClick={() => setHorizon(h)}
                  className={`px-3 py-1 rounded text-xs transition tabular-nums ${
                    horizon === h
                      ? 'bg-slate-800 text-slate-100 font-medium'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {h}d
                </button>
              ))}
            </div>
          </div>
        </header>

        {brief && (
          <section className="bg-[#0d1320] border border-teal-500/35 rounded-lg p-4 mb-5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-semibold text-slate-100">Daily Planning Brief</h2>
                <span className="text-[10px] font-mono text-slate-400 bg-[#070b13] border border-slate-800 px-1.5 py-0.5 rounded">
                  {brief.provider}
                </span>
              </div>
              <button
                onClick={() => setBrief(null)}
                className="text-slate-400 hover:text-slate-200"
              >
                <X size={14} />
              </button>
            </div>
            <div className="chat-markdown text-xs text-slate-300 leading-relaxed">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{brief.summary}</ReactMarkdown>
            </div>
          </section>
        )}

        {overview && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
            <div className="bg-[#0d1320] border border-slate-800/90 rounded-lg p-4">
              <div className="text-xs text-slate-400">Stock Value</div>
              <div className="text-xl font-semibold text-slate-100 mt-1 tabular-nums">
                {formatINR(overview.total_inventory_value)}
              </div>
            </div>
            <div className="bg-[#0d1320] border border-slate-800/90 rounded-lg p-4">
              <div className="text-xs text-slate-400">Critical Stockout</div>
              <div className="text-xl font-semibold text-red-400 mt-1 tabular-nums">
                {overview.critical_count} SKUs
              </div>
            </div>
            <div className="bg-[#0d1320] border border-slate-800/90 rounded-lg p-4">
              <div className="text-xs text-slate-400">Low-Stock Warning</div>
              <div className="text-xl font-semibold text-amber-300 mt-1 tabular-nums">
                {overview.warning_count} SKUs
              </div>
            </div>
            <div className="bg-[#0d1320] border border-slate-800/90 rounded-lg p-4">
              <div className="text-xs text-slate-400">Overstock Tied</div>
              <div className="text-xl font-semibold text-sky-400 mt-1 tabular-nums">
                {formatINR(overview.overstock_value)}
              </div>
            </div>
          </div>
        )}

        {tab === 'dashboard' && (
          <>
            <ForecastPanel forecast={forecast} onDraftPO={handleDraftPO} role={role} />

            <section className="bg-[#0d1320] border border-slate-800/90 rounded-lg p-5">
              <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-sm font-semibold text-slate-100">SKU Health</h2>

                  <div className="relative">
                    <Search
                      size={13}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500"
                    />
                    <input
                      type="text"
                      placeholder="Search SKU or name..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="bg-[#070b13] border border-slate-800 rounded-md pl-7 pr-2.5 py-1 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-teal-500 w-44"
                    />
                  </div>

                  <select
                    value={warehouseFilter}
                    onChange={(e) => setWarehouseFilter(e.target.value)}
                    className="bg-[#070b13] border border-slate-800 rounded-md px-2.5 py-1 text-xs text-slate-200 focus:outline-none focus:border-teal-500"
                  >
                    <option value="all">All Warehouses</option>
                    {warehouses.map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap gap-1">
                  {['all', 'critical', 'warning', 'healthy', 'overstock'].map((st) => (
                    <button
                      key={st}
                      onClick={() => setStatusFilter(st)}
                      className={`px-2.5 py-1 rounded-md text-xs border transition capitalize ${
                        statusFilter === st
                          ? 'bg-slate-800 border-slate-700 text-slate-100 font-medium'
                          : 'bg-transparent border-transparent text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="text-slate-400 text-[11px] border-b border-slate-800">
                      <th className="py-2 px-2 font-medium">SKU</th>
                      <th className="py-2 px-2 font-medium">Product</th>
                      <th className="py-2 px-2 font-medium text-right">Stock</th>
                      <th className="py-2 px-2 font-medium text-right">Avg/Day</th>
                      <th className="py-2 px-2 font-medium text-right">{horizon}d Forecast</th>
                      <th className="py-2 px-2 font-medium text-right">Supply</th>
                      <th className="py-2 px-2 font-medium">Status</th>
                      <th className="py-2 px-2 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="tabular-nums">
                    {filteredInventory.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-6 text-center text-xs text-slate-400">
                          No SKUs match the selected filter.
                        </td>
                      </tr>
                    ) : (
                      filteredInventory.map((item) => (
                      <tr
                        key={item.sku}
                        onClick={() => setSelectedSku(item.sku)}
                        className={`border-b border-slate-800/60 cursor-pointer transition hover:bg-slate-900/70 ${
                          selectedSku === item.sku ? 'bg-teal-500/[0.06]' : ''
                        }`}
                      >
                        <td className="py-2.5 px-2 font-mono font-medium text-slate-200">
                          {item.sku}
                        </td>
                        <td className="py-2.5 px-2">
                          <div className="text-slate-100 font-medium">{item.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {item.category} · {item.warehouse}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-right">{item.current_stock}</td>
                        <td className="py-2.5 px-2 text-right">{item.avg_daily_demand}</td>
                        <td className="py-2.5 px-2 text-right">{item.predicted_demand_total}</td>
                        <td className="py-2.5 px-2 text-right">{item.days_of_supply}d</td>
                        <td className="py-2.5 px-2">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium capitalize border ${
                              STATUS_BADGES[item.status] || ''
                            }`}
                          >
                            {item.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 text-right">
                          {item.recommended_reorder_qty > 0 ? (
                            <button
                              disabled={role === 'viewer'}
                              title={role === 'viewer' ? 'Planner or Admin role required' : ''}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDraftPO(
                                  item.sku,
                                  item.recommended_reorder_qty,
                                  item.reasons.join(' ')
                                );
                              }}
                              className="bg-slate-900 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed border border-slate-700 text-slate-200 px-2.5 py-1 rounded text-[11px] transition"
                            >
                              Order {item.recommended_reorder_qty}
                            </button>
                          ) : (
                            <span className="text-slate-600">—</span>
                          )}
                        </td>
                      </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}

        {tab === 'orders' && (
          <section className="bg-[#0d1320] border border-slate-800/90 rounded-lg p-5">
            <h2 className="text-sm font-semibold text-slate-100 mb-4">Purchase Orders</h2>
            {purchaseOrders.length === 0 ? (
              <p className="text-xs text-slate-400">No purchase orders drafted yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="text-slate-400 text-[11px] border-b border-slate-800">
                      <th className="py-2 px-2 font-medium">ID</th>
                      <th className="py-2 px-2 font-medium">SKU</th>
                      <th className="py-2 px-2 font-medium text-right">Qty</th>
                      <th className="py-2 px-2 font-medium text-right">Cost</th>
                      <th className="py-2 px-2 font-medium">Status</th>
                      <th className="py-2 px-2 font-medium">Reason</th>
                      <th className="py-2 px-2 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="tabular-nums">
                    {purchaseOrders.map((po) => (
                      <tr key={po.id} className="border-b border-slate-800/60">
                        <td className="py-2.5 px-2 font-mono text-slate-400">#{po.id}</td>
                        <td className="py-2.5 px-2 font-mono font-medium text-slate-200">
                          {po.sku}
                        </td>
                        <td className="py-2.5 px-2 text-right">{po.quantity}</td>
                        <td className="py-2.5 px-2 text-right">
                          {formatINR(po.estimated_cost)}
                        </td>
                        <td className="py-2.5 px-2">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium capitalize border ${
                              po.status === 'approved'
                                ? STATUS_BADGES.healthy
                                : po.status === 'cancelled'
                                ? STATUS_BADGES.critical
                                : STATUS_BADGES.warning
                            }`}
                          >
                            {po.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 max-w-xs text-slate-400">{po.reason}</td>
                        <td className="py-2.5 px-2 text-right">
                          <div className="inline-flex gap-1.5">
                            <button
                              onClick={() => handlePreviewEmail(po.id)}
                              disabled={emailLoadingId === po.id}
                              className="inline-flex items-center gap-1 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 px-2 py-1 rounded text-[11px]"
                            >
                              <Mail size={11} />
                              {emailLoadingId === po.id ? '...' : 'Email'}
                            </button>
                            {po.status === 'draft' && (
                              <>
                                <button
                                  onClick={() => handlePOStatus(po.id, 'approved')}
                                  className="bg-teal-600 hover:bg-teal-500 text-white px-2.5 py-1 rounded text-[11px] font-medium"
                                >
                                  Approve
                                </button>
                                <button
                                  onClick={() => handlePOStatus(po.id, 'cancelled')}
                                  className="bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 px-2.5 py-1 rounded text-[11px]"
                                >
                                  Cancel
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {tab === 'pipeline' && (
          <section className="bg-[#0d1320] border border-slate-800/90 rounded-lg p-5">
            <h2 className="text-sm font-semibold text-slate-100 mb-2">Sales CSV Ingestion</h2>
            <p className="text-xs text-slate-400 leading-relaxed mb-4">
              Columns: <code className="text-teal-400">sku, date, units_sold</code> (optional:{' '}
              <code className="text-teal-400">promo_flag, current_stock</code>). Negative or missing
              quantities are imputed to 0; unknown SKUs are skipped.
            </p>
            <label
              className={`inline-flex items-center gap-2 text-white text-xs font-medium px-3.5 py-2 rounded-md transition ${
                role === 'viewer'
                  ? 'bg-slate-800 opacity-50 cursor-not-allowed'
                  : 'bg-teal-600 hover:bg-teal-500 cursor-pointer'
              }`}
            >
              <Upload size={14} />
              Upload CSV
              <input
                type="file"
                accept=".csv"
                hidden
                disabled={role === 'viewer'}
                onChange={handleCsvUpload}
              />
            </label>

            {csvResult && (
              <div className="mt-4 p-3.5 rounded-md bg-[#070b13] border border-slate-800 text-xs tabular-nums">
                <div>
                  Ingested: <strong>{csvResult.rows_ingested}</strong> · Cleaned:{' '}
                  <strong>{csvResult.rows_cleaned}</strong> · Skipped:{' '}
                  <strong>{csvResult.rows_skipped}</strong>
                </div>
                {csvResult.warnings?.length > 0 && (
                  <ul className="mt-2 list-disc list-inside text-amber-300 space-y-1">
                    {csvResult.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>
        )}

        {tab === 'audit' && (
          <section className="bg-[#0d1320] border border-slate-800/90 rounded-lg p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-slate-100">RBAC Audit Log</h2>
              <button
                onClick={() => loadAudit(role)}
                className="text-xs text-slate-400 hover:text-slate-200 border border-slate-800 px-2.5 py-1 rounded"
              >
                Refresh
              </button>
            </div>

            {auditError ? (
              <div className="p-3.5 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
                {auditError} — Sign in as an <strong>Admin</strong> on the login page to inspect
                audit logs.
              </div>
            ) : auditLogs.length === 0 ? (
              <p className="text-xs text-slate-400">No audit events recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="text-slate-400 text-[11px] border-b border-slate-800">
                      <th className="py-2 px-2 font-medium">Time</th>
                      <th className="py-2 px-2 font-medium">Role</th>
                      <th className="py-2 px-2 font-medium">Action</th>
                      <th className="py-2 px-2 font-medium">Details</th>
                    </tr>
                  </thead>
                  <tbody className="tabular-nums">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="border-b border-slate-800/60">
                        <td className="py-2.5 px-2 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                          {formatIST(log.created_at)}
                        </td>
                        <td className="py-2.5 px-2 capitalize text-slate-200">{log.role}</td>
                        <td className="py-2.5 px-2 font-mono text-teal-400">{log.action}</td>
                        <td className="py-2.5 px-2 text-slate-300">{log.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>

      <ChatPanel role={role} onDraftPO={handleDraftPO} onRefresh={loadAll} />

      {/* Supplier Email Preview Modal */}
      {emailModal && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50">
          <div className="bg-[#0d1320] border border-slate-800 rounded-lg max-w-lg w-full p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-100">
                Supplier Email Draft · PO #{emailModal.po_id}
              </h3>
              <button
                onClick={() => setEmailModal(null)}
                className="text-slate-400 hover:text-slate-200"
              >
                <X size={15} />
              </button>
            </div>
            <div className="text-xs text-slate-400 space-y-1 mb-3">
              <div>
                <span className="text-slate-500">To:</span> {emailModal.to_email}
              </div>
              <div>
                <span className="text-slate-500">Subject:</span> {emailModal.subject}
              </div>
            </div>
            <pre className="bg-[#070b13] border border-slate-800 rounded-md p-3 text-xs text-slate-200 whitespace-pre-wrap font-sans leading-relaxed max-h-72 overflow-y-auto">
              {emailModal.body}
            </pre>
            <div className="mt-4 flex justify-between items-center">
              <span className="text-[10px] font-mono text-slate-400">{emailModal.provider}</span>
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(
                    `To: ${emailModal.to_email}\nSubject: ${emailModal.subject}\n\n${emailModal.body}`
                  );
                  showToast('Copied email draft to clipboard');
                }}
                className="inline-flex items-center gap-1.5 bg-teal-600 hover:bg-teal-500 text-white text-xs font-medium px-3 py-1.5 rounded-md"
              >
                <Copy size={13} />
                Copy Email
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 bg-[#161f30] border border-slate-700 text-slate-100 px-4 py-2 rounded-md text-xs shadow-xl z-50">
          {toast}
        </div>
      )}
    </div>
  );
}
