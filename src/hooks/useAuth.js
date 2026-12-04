import { createContext, useContext } from 'react';

// Contexto de autenticación del administrador.
// Está separado de AuthContext.jsx (que solo exporta el componente AuthProvider)
// para que la recarga en caliente de Vite (Fast Refresh) funcione correctamente.
export const AuthContext = createContext(null);

// Devuelve { user, login, logout, loading }. Debe usarse dentro de <AuthProvider>.
export function useAuth() {
  return useContext(AuthContext);
}
