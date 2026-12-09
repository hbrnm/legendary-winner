"use client";

// From Uiverse.io by Pradeepsaranbishnoi - https://uiverse.io/Pradeepsaranbishnoi/strong-treefrog-90
// MIT License, Copyright (c) Pradeepsaranbishnoi (Pradeep Saran)

import { useState } from "react";

export function ThemeToggle() {
  const [checked, setChecked] = useState(false);

  return (
    <>
      <input
        id="ut-switch"
        type="checkbox"
        checked={checked}
        onChange={(e) => setChecked(e.target.checked)}
      />
      <div className="ut-app">
        <div className="ut-body">
          <div className="ut-phone">
            <div className="ut-menu">
              <div className="ut-time">4:20</div>
              <div className="ut-icons">
                <div className="ut-network"></div>
                <div className="ut-battery"></div>
              </div>
            </div>

            <div className="ut-content">
              <div className="ut-circle">
                <div className="ut-crescent"></div>
              </div>

              <label htmlFor="ut-switch" className="ut-label">
                <div className="ut-toggle"></div>
                <div className="ut-names">
                  <p className="ut-light">Light</p>
                  <p className="ut-dark">Dark</p>
                </div>
              </label>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
