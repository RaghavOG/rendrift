'use client';

import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { X, Mail, Lock, User as UserIcon, Sparkles, Loader2, ShieldCheck } from 'lucide-react';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultMode?: 'login' | 'register';
}

export function AuthModal({ isOpen, onClose, defaultMode = 'login' }: AuthModalProps) {
  const { login, register, demoLogin } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>(defaultMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      if (mode === 'login') {
        const res = await login(email, password);
        if (res.success) {
          onClose();
        } else {
          setError(res.error || 'Login failed');
        }
      } else {
        const res = await register(email, password, name);
        if (res.success) {
          onClose();
        } else {
          setError(res.error || 'Registration failed');
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemoSignIn = async () => {
    setError(null);
    setIsSubmitting(true);
    try {
      const res = await demoLogin();
      if (res.success) {
        onClose();
      } else {
        setError(res.error || 'Demo login failed');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60 animate-in fade-in duration-200">
      <div className="relative w-full max-w-md bg-surface-card border border-hairline rounded-lg p-8 text-ink">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-md text-muted hover:text-ink hover:bg-canvas-soft transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-10 h-10 rounded-md bg-ink text-canvas mb-3">
            <ShieldCheck className="w-5 h-5 text-canvas" />
          </div>
          <h2 className="text-[22px] font-normal tracking-display-sm text-ink font-display">
            {mode === 'login' ? 'Sign in to Rendrift' : 'Create your Rendrift account'}
          </h2>
          <p className="text-[13px] text-body mt-1">
            Access your distributed transcode DAGs, adaptive video streams, and cloud storage
          </p>
        </div>

        {/* 1-Click Demo Account Quick Action */}
        <div className="mb-5">
          <button
            type="button"
            onClick={handleDemoSignIn}
            disabled={isSubmitting}
            className="w-full py-2.5 px-4 rounded-md bg-canvas-soft hover:bg-hairline-soft border border-hairline text-ink font-medium text-[13px] flex items-center justify-center gap-2 transition-colors"
          >
            <Sparkles className="w-4 h-4 text-primary" />
            <span>Instant Access: 1-Click Demo Account</span>
          </button>
        </div>

        <div className="relative flex items-center justify-center mb-5">
          <div className="border-t border-hairline w-full" />
          <span className="bg-surface-card px-3 text-[11px] font-mono uppercase tracking-caption text-muted">
            or continue with credentials
          </span>
          <div className="border-t border-hairline w-full" />
        </div>

        {/* Tab switch */}
        <div className="flex bg-canvas-soft p-1 rounded-md border border-hairline mb-5">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`flex-1 py-1.5 text-[13px] font-medium rounded-xs transition-colors ${
              mode === 'login'
                ? 'bg-surface-card text-ink border border-hairline font-semibold'
                : 'text-muted hover:text-ink'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`flex-1 py-1.5 text-[13px] font-medium rounded-xs transition-colors ${
              mode === 'register'
                ? 'bg-surface-card text-ink border border-hairline font-semibold'
                : 'text-muted hover:text-ink'
            }`}
          >
            Create Account
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-md bg-semantic-error/10 border border-semantic-error/20 text-semantic-error text-[12px] flex items-center gap-2">
            <span>{error}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label className="block text-[12px] font-medium text-ink mb-1.5">Full Name</label>
              <div className="relative">
                <UserIcon className="absolute left-3 top-3 w-4 h-4 text-muted" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivers"
                  className="w-full bg-surface-card border border-hairline focus:border-ink rounded-md pl-9 pr-3 py-2 text-[13px] text-ink placeholder-muted transition-colors outline-none h-11"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-[12px] font-medium text-ink mb-1.5">Email Address</label>
            <div className="relative">
              <Mail className="absolute left-3 top-3 w-4 h-4 text-muted" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="demo@rendrift.io"
                className="w-full bg-surface-card border border-hairline focus:border-ink rounded-md pl-9 pr-3 py-2 text-[13px] text-ink placeholder-muted transition-colors outline-none h-11"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-ink mb-1.5">Password</label>
            <div className="relative">
              <Lock className="absolute left-3 top-3 w-4 h-4 text-muted" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-surface-card border border-hairline focus:border-ink rounded-md pl-9 pr-3 py-2 text-[13px] text-ink placeholder-muted transition-colors outline-none h-11"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full h-10 px-4 rounded-md bg-primary hover:bg-primary-hover active:bg-primary-active text-white font-medium text-[14px] flex items-center justify-center gap-2 transition-colors mt-2 disabled:opacity-50"
          >
            {isSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : mode === 'login' ? (
              'Sign In'
            ) : (
              'Create Account'
            )}
          </button>
        </form>

        <p className="text-[11px] text-muted text-center mt-5">
          By signing in, you agree to Rendrift's Media Pipeline Terms & Policies.
        </p>
      </div>
    </div>
  );
}
