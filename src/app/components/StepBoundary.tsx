// O eroare într-un pas nu oprește toată aplicația: pasul afișează un mesaj, ceilalți pași
// rămân folosibili (ca în versiunea actuală).
import { Component, type ReactNode } from "react";
import { TriangleAlert } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

export default class StepBoundary extends Component<{ name: string; children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.error(`Eroare în pasul „${this.props.name}”`, error);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <Card className="border-destructive/20 bg-destructive/5">
        <CardContent className="pt-6">
          <div className="flex items-center gap-3 text-destructive">
            <TriangleAlert className="h-5 w-5" />
            <div>
              <p className="font-medium">Eroare în pasul „{this.props.name}”</p>
              <p className="text-sm text-muted-foreground">Pasul nu s-a putut încărca. Datele introduse sunt păstrate; reîncărcați pagina.</p>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }
}
