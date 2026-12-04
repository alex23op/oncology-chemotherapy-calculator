import { HashRouter, Route, Routes } from "react-router-dom";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SmartNavProvider } from "./smartNav";
import Calculator from "./pages/Calculator";
import Scheduler from "./pages/Scheduler";
import NotFound from "./pages/NotFound";

export default function App() {
  return (
    <SmartNavProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <HashRouter>
          <Routes>
            <Route path="/" element={<Calculator />} />
            <Route path="/programari" element={<Scheduler />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </HashRouter>
      </TooltipProvider>
    </SmartNavProvider>
  );
}
