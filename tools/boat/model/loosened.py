"""What in a room can come loose: cups, books, pillows, tins. A thing is marked where it is drawn, with `@looses('mug', 'sinks')` before its function or `with loose(m, 'tin', 'sinks'):` round a few
shapes. loose.py works out its box in the boat's metres from the finished triangles. Only the outermost mark counts. Kinds (docs/submarine-shared.md, section 10): floats, sinks,
soaks (floats, and goes down after a while)"""
import functools
class loose:
    def __init__(self, m, name, kind): self.m, self.name, self.kind = m, name, kind
    def __enter__(self): m = self.m; m.deep = getattr(m, 'deep', 0) + 1; self.was = (len(m.P), len(getattr(m, 'words', ())) + len(getattr(m, 'screens', ())) + len(getattr(m, 'dots', ()))); return self
    def __exit__(self, *a):
        m = self.m; m.deep -= 1; n = len(m.P)
        if not m.deep and n > self.was[0]: m.__dict__.setdefault('loosed', []).append(dict(name=self.name, kind=self.kind, lists=(self.was[0], n), lettered=len(getattr(m, 'words', ())) + len(getattr(m, 'screens', ())) + len(getattr(m, 'dots', ())) > self.was[1]))
def looses(name, kind, lift=0.):
    """lift: metres above what it lies on. Without it the top of a table can lie in the same plane as its underside, and then belongs to neither box"""
    def wrap(f):
        @functools.wraps(f)
        def g(m, *a, **k):
            with m.push((0, lift, 0)), loose(m, name, kind): return f(m, *a, **k)
        return g
    return wrap
