import { createContext, useContext } from 'react'

/**
 * The public marketing pages work even before Supabase is configured, so they read
 * auth state through this optional context instead of requiring <AuthProvider>.
 * <AuthProvider> value is mirrored here by <AuthBridge> in App.jsx.
 */
export const AuthOptionalContext = createContext(null)
export const useAuthOptional = () => useContext(AuthOptionalContext)
