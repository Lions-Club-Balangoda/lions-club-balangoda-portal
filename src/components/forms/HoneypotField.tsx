'use client';

import React from 'react';

interface HoneypotFieldProps {
  value: string;
  onChange: (value: string) => void;
  id?: string;
}

/**
 * Accessible Honeypot Field (LBW-53)
 * Visually hidden and excluded from keyboard tab order and assistive technology.
 * Legitimate users never interact with this field; automated bots that fill all
 * inputs trigger server-side silent rejection.
 */
export function HoneypotField({
  value,
  onChange,
  id = 'website',
}: HoneypotFieldProps) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -left-[9999px] h-0 w-0 overflow-hidden opacity-0"
    >
      <label htmlFor={id}>Website</label>
      <input
        id={id}
        name="website"
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        tabIndex={-1}
        autoComplete="off"
      />
    </div>
  );
}
