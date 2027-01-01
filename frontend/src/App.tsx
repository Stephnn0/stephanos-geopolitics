import { useEffect, useState } from "react";
import { Menu } from "./panels/Menu";
import { notice } from "./panels/notice";
import { TopBar } from "./panels/TopBar";
import { useCountries, useLiveUpdates, useSignposts, useStatus } from "./queries";
import { History } from "./sections/History";
import { Home } from "./sections/Home";
import { useTracker } from "./state";

export function App() {
  const { section, select, selected, panel, setPanel } = useTracker();
  const home = section === "globe";
  const open = home && (selected !== null || panel !== null);
  const [menu, setMenu] = useState(false);
  const status = useStatus();
  const countries = useCountries();
  const signposts = useSignposts();
  useLiveUpdates();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      // One layer at a time: the country first, then the list it was picked from.
      if (selected) select(null);
      else setPanel(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected]);

  const message = home && notice(status.data, status.isError);
  return (
    <div className="app">
      <div className="top" inert={open || menu}>
        <TopBar met={signposts.data?.filter((s) => s.new).length} onMenu={() => setMenu(true)} />
        {message && (
          <p className="notice" role="status">
            {message}
          </p>
        )}
      </div>
      <div className="section" inert={menu}>
        {home ? <Home countries={countries.data} status={status.data} /> : <History />}
      </div>
      {menu && <Menu onClose={() => setMenu(false)} />}
    </div>
  );
}
