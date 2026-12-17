'use client';

import React, { useState } from 'react';
import Link from 'next/link';

/**
 * 비밀번호 찾기(재설정) - 아이디 + 전화번호로 SMS 인증 후 새 비밀번호 설정
 */
export default function FindPasswordPage() {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [loginId, setLoginId] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [devCode, setDevCode] = useState('');

  const requestOtp = async () => {
    setError('');
    if (!loginId.trim() || !phone.trim()) {
      setError('Please enter your ID and phone number.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ purpose: 'reset_password', loginId, phone }),
      });
      const result = await res.json();
      if (!res.ok || !result.success) throw new Error(result?.error || 'Failed to send verification code.');
      setDevCode(result.data?.devCode || '');
      setStep(2);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async () => {
    setError('');
    if (!otp.trim()) {
      setError('Please enter the verification code.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, code: otp, purpose: 'reset_password' }),
      });
      const result = await res.json();
      if (!res.ok || !result.success) throw new Error(result?.error || 'Invalid or expired code.');
      setStep(3);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  const submitNewPassword = async () => {
    setError('');
    if (newPassword.length < 4) {
      setError('Password must be at least 4 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ loginId, phone, newPassword }),
      });
      const result = await res.json();
      if (!res.ok || !result.success) throw new Error(result?.error || 'Failed to reset password.');
      setStep(4);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#EAF6FC] flex items-center justify-center p-4">
      <div className="bg-white rounded-[28px] shadow-[0_20px_50px_-24px_rgba(3,145,211,0.4)] border border-[#0391D3]/10 p-8 md:p-12 max-w-md w-full">
        <Link href="/" className="flex justify-center mb-6">
          <div className="text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/khia-crest.png" alt="KHIA" className="h-12 w-auto mx-auto mb-2" />
            <h1 className="text-2xl font-bold text-[#0E2C44]">My KHIA</h1>
          </div>
        </Link>

        <h2 className="text-lg font-bold text-gray-800 mb-1 text-center">Reset Password</h2>
        <p className="text-sm text-gray-500 mb-6 text-center">
          Verify with your registered phone number to set a new password.
        </p>

        {error && (
          <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-3 rounded mb-4 text-sm">{error}</div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div>
              <label className="block text-gray-700 font-bold mb-2 text-sm">ID</label>
              <input
                type="text"
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                className="w-full px-4 py-2 border-2 border-gray-300 rounded-lg focus:outline-none focus:border-[#0391D3] transition"
                placeholder="Your ID"
                disabled={loading}
              />
            </div>
            <div>
              <label className="block text-gray-700 font-bold mb-2 text-sm">Phone Number</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-4 py-2 border-2 border-gray-300 rounded-lg focus:outline-none focus:border-[#0391D3] transition"
                placeholder="010-1234-5678"
                disabled={loading}
              />
            </div>
            <button
              onClick={requestOtp}
              disabled={loading}
              className={`w-full py-3 px-4 rounded-lg font-bold text-white transition ${
                loading ? 'bg-gray-400 cursor-not-allowed' : 'bg-[#0391D3] hover:bg-[#0E6FB8]'
              }`}
            >
              {loading ? 'Sending...' : 'Send Verification Code'}
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            {devCode && (
              <div className="bg-yellow-50 border-l-4 border-yellow-400 rounded p-3 text-xs text-gray-600">
                Test mode (SMS not connected yet) — your code is <b>{devCode}</b>
              </div>
            )}
            <div>
              <label className="block text-gray-700 font-bold mb-2 text-sm">Verification Code</label>
              <input
                type="text"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                className="w-full px-4 py-2 border-2 border-gray-300 rounded-lg focus:outline-none focus:border-[#0391D3] transition tracking-widest"
                placeholder="6-digit code"
                disabled={loading}
              />
            </div>
            <button
              onClick={verifyOtp}
              disabled={loading}
              className={`w-full py-3 px-4 rounded-lg font-bold text-white transition ${
                loading ? 'bg-gray-400 cursor-not-allowed' : 'bg-[#0391D3] hover:bg-[#0E6FB8]'
              }`}
            >
              {loading ? 'Verifying...' : 'Verify'}
            </button>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div>
              <label className="block text-gray-700 font-bold mb-2 text-sm">New Password</label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-4 py-2 border-2 border-gray-300 rounded-lg focus:outline-none focus:border-[#0391D3] transition"
                placeholder="At least 4 characters"
                disabled={loading}
              />
            </div>
            <div>
              <label className="block text-gray-700 font-bold mb-2 text-sm">Confirm Password</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-4 py-2 border-2 border-gray-300 rounded-lg focus:outline-none focus:border-[#0391D3] transition"
                placeholder="Re-enter password"
                disabled={loading}
              />
            </div>
            <button
              onClick={submitNewPassword}
              disabled={loading}
              className={`w-full py-3 px-4 rounded-lg font-bold text-white transition ${
                loading ? 'bg-gray-400 cursor-not-allowed' : 'bg-[#0391D3] hover:bg-[#0E6FB8]'
              }`}
            >
              {loading ? 'Saving...' : 'Reset Password'}
            </button>
          </div>
        )}

        {step === 4 && (
          <div className="text-center space-y-4">
            <div className="text-4xl">✅</div>
            <p className="text-gray-700">Your password has been reset. Please log in again.</p>
            <Link
              href="/login"
              className="inline-block w-full py-3 px-4 rounded-lg font-bold text-white bg-[#0391D3] hover:bg-[#0E6FB8] transition"
            >
              Go to Log In
            </Link>
          </div>
        )}

        <div className="text-center mt-6 space-y-2">
          <p className="text-sm text-gray-600">
            <Link href="/find-id" className="text-[#0391D3] font-bold hover:underline">
              Forgot ID?
            </Link>
          </p>
          <Link href="/login" className="block text-sm text-gray-600 hover:text-[#0391D3] transition">
            ← Back to Log In
          </Link>
        </div>
      </div>
    </div>
  );
}
