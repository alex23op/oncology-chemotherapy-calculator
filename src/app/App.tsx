// Structura aplicației, ca în versiunea actuală: preferințele de navigare, starea
// formularului (cu dialogul „Reia datele”), notificările și cele trei pagini.
import { HashRouter, Route, Routes } from "react-router-dom";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { SmartNavProvider } from "./smartNav";
import { PersistenceProvider } from "./state/persistence";
import Calculator from "./pages/Calculator";
import Scheduler from "./pages/Scheduler";
import NotFound from "./pages/NotFound";

export default function App() {
  return (
    <SmartNavProvider>
      <PersistenceProvider>
        <Toaster />
        <Sonner />
        <HashRouter>
          <Routes>
            <Route path="/" element={<Calculator />} />
            <Route path="/programari" element={<Scheduler />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </HashRouter>
      </PersistenceProvider>
    </SmartNavProvider>
  );
}
