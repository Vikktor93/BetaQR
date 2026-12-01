import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePrinters } from '../hooks/usePrinters';
import { useAuth } from '../context/AuthContext';
import PrinterCard from '../components/admin/PrinterCard';
import ConfirmModal from '../components/admin/ConfirmModal';
import PrinterFormModal from '../components/admin/PrinterFormModal';
import PrinterQrModal from '../components/admin/PrinterQrModal';
import SessionsHistory from '../components/admin/SessionsHistory';
import { stopPrintSession, createPrinter, updatePrinter, deletePrinter } from '../services/printerService';
import { PRINTER_STATUS, STOPPED_BY, normalizePrinterStatus } from '../config/status';
import { LayoutGrid, Loader2, AlertTriangle, LogOut, Plus, LayoutDashboard, History } from 'lucide-react';

export default function AdminDashboard() {
  const { printers, loading, error } = usePrinters();
  const { logout } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('printers');
  const [expandedId, setExpandedId] = useState(null);
  const [forcingId, setForcingId] = useState(null);

  // Estado para el modal de visualización e impresión de QR
  const [qrModalPrinter, setQrModalPrinter] = useState(null);

  const [confirmModalState, setConfirmModalState] = useState({
    isOpen: false,
    title: '',
    message: '',
    confirmText: 'Confirmar',
    variant: 'danger',
    action: null,
  });

  const [formModalState, setFormModalState] = useState({
    isOpen: false,
    printer: null,
  });
  const [isUpdating, setIsUpdating] = useState(false);
  const [formError, setFormError] = useState('');

  const countByStatus = (status) =>
    printers.filter((p) => normalizePrinterStatus(p.status) === status).length;
  const disponibles = countByStatus(PRINTER_STATUS.AVAILABLE);
  const ocupadas = countByStatus(PRINTER_STATUS.BUSY);
  const noDisponibles = countByStatus(PRINTER_STATUS.UNAVAILABLE);

  const summaryChips = [
    {
      label: 'disponibles',
      count: disponibles,
      dot: 'bg-emerald-500',
      style: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
    {
      label: 'en uso',
      count: ocupadas,
      dot: 'bg-amber-500',
      style: 'bg-amber-50 text-amber-700 border-amber-200',
    },
    {
      label: 'no disponibles',
      count: noDisponibles,
      dot: 'bg-rose-500',
      style: 'bg-rose-50 text-rose-700 border-rose-200',
    },
  ];

  const handleToggle = (id) => {
    setExpandedId((current) => (current === id ? null : id));
  };

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch (err) {
      console.error('Error al cerrar sesión:', err);
    }
  };

  const handleForceStopClick = (printer) => {
    setConfirmModalState({
      isOpen: true,
      title: '¿Finalizar Impresión?',
      message: `Esto detendrá la sesión de "${printer.name}" y liberará el equipo para otros estudiantes.`,
      confirmText: 'Finalizar Sesión',
      variant: 'warning',
      action: async () => {
        const printerId = printer.docId || printer.id;
        setForcingId(printerId);
        try {
          await stopPrintSession(printer, STOPPED_BY.ADMIN);
        } catch (err) {
          console.error(err);
        } finally {
          setForcingId(null);
          setConfirmModalState((prev) => ({ ...prev, isOpen: false }));
        }
      },
    });
  };

  const handleDeleteClick = (printer) => {
    setConfirmModalState({
      isOpen: true,
      title: '¿Eliminar Impresora?',
      message: `¿Estás seguro de que deseas eliminar "${printer.name}"? Esta acción removerá el equipo permanentemente.`,
      confirmText: 'Eliminar Equipo',
      variant: 'danger',
      action: async () => {
        const printerId = printer.docId || printer.id;
        try {
          await deletePrinter(printerId);
        } catch (err) {
          console.error('Error al eliminar impresora:', err);
        } finally {
          setConfirmModalState((prev) => ({ ...prev, isOpen: false }));
        }
      },
    });
  };

  const handleCreateClick = () => {
    setFormError('');
    setFormModalState({ isOpen: true, printer: null });
  };

  const handleEditClick = (printer) => {
    setFormError('');
    setFormModalState({ isOpen: true, printer });
  };

  const closeFormModal = () => {
    setFormError('');
    setFormModalState({ isOpen: false, printer: null });
  };

  const handleSavePrinter = async (data) => {
    const editing = formModalState.printer;
    setIsUpdating(true);
    setFormError('');
    try {
      if (editing) {
        await updatePrinter(editing.docId || editing.id, data);
        closeFormModal();
      } else {
        const newPrinter = await createPrinter(data);
        setFormModalState({ isOpen: true, printer: newPrinter });
      }
    } catch (err) {
      console.error('Error al guardar impresora:', err);
      setFormError('No se pudo guardar la impresora. Intenta nuevamente.');
    } finally {
      setIsUpdating(false);
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center bg-slate-50 p-4">
        <Loader2 className="w-10 h-10 text-blue-600 animate-spin mb-2" />
        <p className="text-sm font-medium text-slate-500">Cargando impresoras...</p>
      </main>
    );
  }

  if (error) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="bg-white p-6 rounded-2xl shadow-xs max-w-sm w-full text-center border border-red-100">
          <AlertTriangle className="w-12 h-12 text-red-500 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-slate-800">Error al cargar el dashboard</h2>
          <p className="text-sm text-slate-600 mt-1">
            No se pudo conectar con la base de datos de impresoras.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 p-4 md:p-8">
      <header className="max-w-4xl mx-auto mb-6">
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
                <LayoutGrid className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-900">Dashboard de Impresoras</h1>
                <p className="text-xs text-slate-500">
                  Laboratorio de Prototipado 3D (Lab 303) · Estado en vivo
                </p>
              </div>
            </div>

            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-2 px-3 sm:px-4 py-2 text-sm font-semibold text-white bg-slate-800 hover:bg-slate-900 active:scale-[0.98] rounded-xl shadow-sm transition-all cursor-pointer"
              title="Cerrar sesión"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Cerrar Sesión</span>
            </button>
          </div>

          {/* Selector de pestañas */}
          <div className="flex items-center gap-2 border-b border-slate-200 mt-5">
            <button
              onClick={() => setActiveTab('printers')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-all cursor-pointer ${
                activeTab === 'printers'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              <LayoutDashboard className="w-4 h-4" />
              Monitoreo en Vivo
            </button>

            <button
              onClick={() => setActiveTab('history')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-all cursor-pointer ${
                activeTab === 'history'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              <History className="w-4 h-4" />
              Historial de Sesiones
            </button>
          </div>

          {activeTab === 'printers' && (
            <div className="flex flex-wrap items-center gap-2 mt-4 pt-2">
              {summaryChips.map((chip) => (
                <span
                  key={chip.label}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${chip.style}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${chip.dot}`}></span>
                  {chip.count} {chip.label}
                </span>
              ))}

              <button
                onClick={handleCreateClick}
                className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 active:scale-[0.98] rounded-xl shadow-sm transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Agregar impresora
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Contenido condicional */}
      {activeTab === 'printers' ? (
        printers.length === 0 ? (
          <div className="max-w-4xl mx-auto bg-white p-6 rounded-2xl shadow-xs border border-slate-200 text-center text-sm text-slate-500">
            <p>Aún no hay impresoras registradas en el laboratorio.</p>
            <button
              onClick={handleCreateClick}
              className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Agregar la primera impresora
            </button>
          </div>
        ) : (
          <div className="max-w-4xl mx-auto flex flex-col gap-3">
            {printers.map((printer) => {
              const pId = printer.docId || printer.id;
              return (
                <PrinterCard
                  key={pId}
                  printer={printer}
                  isExpanded={expandedId === pId}
                  onToggle={() => handleToggle(pId)}
                  onForceStop={handleForceStopClick}
                  onEdit={handleEditClick}
                  onDelete={handleDeleteClick}
                  onShowQr={(p) => setQrModalPrinter(p)}
                  isForcing={forcingId === pId}
                />
              );
            })}
          </div>
        )
      ) : (
        <div className="max-w-4xl mx-auto">
          <SessionsHistory />
        </div>
      )}

      {/* Modal de Código QR e Impresión */}
      <PrinterQrModal
        isOpen={Boolean(qrModalPrinter)}
        onClose={() => setQrModalPrinter(null)}
        printer={qrModalPrinter}
        onPrinterUpdated={(updated) => setQrModalPrinter(updated)}
      />

      {/* Modales de confirmación y formulario */}
      <ConfirmModal
        isOpen={confirmModalState.isOpen}
        title={confirmModalState.title}
        message={confirmModalState.message}
        confirmText={confirmModalState.confirmText}
        variant={confirmModalState.variant}
        onConfirm={confirmModalState.action}
        onCancel={() => setConfirmModalState((prev) => ({ ...prev, isOpen: false }))}
      />

      <PrinterFormModal
        key={formModalState.printer?.docId || formModalState.printer?.id || 'nueva'}
        isOpen={formModalState.isOpen}
        printer={formModalState.printer}
        onClose={closeFormModal}
        onSave={handleSavePrinter}
        isLoading={isUpdating}
        errorMessage={formError}
      />
    </main>
  );
}
