(function() {
    // Helper: detect if a key/value is likely a tracker
    function isTracker(key) {
      const trackers = ["ga", "_gid", "_ga", "fb", "pixel", "utm", "track"];
      return trackers.some(t => key.toLowerCase().includes(t));
    }
  
    // Collect data
    const cookies = document.cookie ? document.cookie.split("; ").map(c => c.trim()) : [];
    const localData = { ...localStorage };
    const sessionData = { ...sessionStorage };
  
    // Categorize localStorage
    const categorizedLocal = { safe: {}, tracker: {}, pref: {}, session: {} };
    for (const key in localData) {
      if (isTracker(key)) categorizedLocal.tracker[key] = localData[key];
      else if (key.toLowerCase().includes("theme") || key.toLowerCase().includes("lang")) categorizedLocal.pref[key] = localData[key];
      else categorizedLocal.safe[key] = localData[key];
    }
  
    // Send data to popup
    chrome.runtime.sendMessage({
      type: "scanResult",
      data: {
        cookies,
        localStorage: categorizedLocal.safe,
        trackers: categorizedLocal.tracker,
        preferences: categorizedLocal.pref,
        sessionStorage: sessionData
      }
    });
  })();
  