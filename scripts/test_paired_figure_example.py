import csv
import os
import subprocess
import tempfile
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'static/tools/figure-guide-assets'
SCRIPT = ASSETS / 'paired-figure-example.R'
SAMPLE = ASSETS / 'paired-figure-example.csv'
DATA = 'id,group,value\nP01,Reference,3\nP02,Reference,5\nP01,Exposed,4\nP02,Exposed,7\n'

class PairedFigure(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.dir = Path(self.tmp.name)
        self.input = self.dir / 'input.csv'
        self.output = self.dir / 'figure.svg'
        self.input.write_text(DATA)
    def run_plot(self):
        return subprocess.run(['Rscript','--vanilla',str(SCRIPT),str(self.input),str(self.output),'Reference','Exposed','Example units'], cwd=self.dir, capture_output=True,text=True)
    def test_complete_pairs_produce_editable_svg(self):
        p = self.run_plot()
        self.assertEqual(p.returncode, 0, p.stderr)
        root = ET.parse(self.output).getroot()
        ns = {'s':'http://www.w3.org/2000/svg'}
        self.assertEqual(len(root.findall('.//s:circle',ns)),4)
        self.assertEqual(len([e for e in root.findall('.//s:polyline',ns) if '#A5BDB6' in e.get('style','')]),2)
        text=' '.join(''.join(x.itertext()) for x in root.findall('.//s:text',ns))
        for label in ['Reference','Exposed','Example units']:
            self.assertIn(label,text)
    def test_missing_pair_is_rejected(self):
        self.input.write_text(DATA.replace('P02,Exposed,7\n',''))
        p=self.run_plot();self.assertNotEqual(p.returncode,0);self.assertFalse(self.output.exists())
    def test_duplicate_pair_is_rejected(self):
        self.input.write_text(DATA+'P01,Exposed,5\n')
        p=self.run_plot();self.assertNotEqual(p.returncode,0);self.assertFalse(self.output.exists())
    def test_invalid_value_is_rejected(self):
        self.input.write_text(DATA.replace('Exposed,7','Exposed,NaN'))
        p=self.run_plot();self.assertNotEqual(p.returncode,0);self.assertFalse(self.output.exists())
    def test_shuffled_rows_preserve_pairs(self):
        first=self.run_plot();self.assertEqual(first.returncode,0,first.stderr)
        ns={'s':'http://www.w3.org/2000/svg'}
        def paths():
            root=ET.parse(self.output).getroot()
            return sorted(e.get('points') for e in root.findall('.//s:polyline',ns) if '#A5BDB6' in e.get('style',''))
        original=paths();self.output.unlink()
        self.input.write_text('id,group,value\nP02,Exposed,7\nP01,Reference,3\nP02,Reference,5\nP01,Exposed,4\n')
        second=self.run_plot();self.assertEqual(second.returncode,0,second.stderr)
        self.assertEqual(paths(),original)
    def test_nonzero_underflow_is_rejected(self):
        self.input.write_text(DATA.replace('Exposed,7','Exposed,1e-999'))
        p=self.run_plot();self.assertNotEqual(p.returncode,0);self.assertFalse(self.output.exists())
    def test_existing_output_is_not_overwritten(self):
        self.output.write_bytes(b'existing')
        p=self.run_plot();self.assertNotEqual(p.returncode,0);self.assertEqual(self.output.read_bytes(),b'existing')
    def test_symbolic_output_is_not_overwritten(self):
        target=self.dir/'absent';self.output.symlink_to(target)
        p=self.run_plot();self.assertNotEqual(p.returncode,0);self.assertFalse(target.exists())
    def test_public_sample_has_six_complete_pairs(self):
        with SAMPLE.open(newline='') as f: rows=list(csv.DictReader(f))
        self.assertEqual(len(rows),12)
        self.assertEqual(len({r['id'] for r in rows}),6)
        self.input.write_text(SAMPLE.read_text())
        p=self.run_plot();self.assertEqual(p.returncode,0,p.stderr)
        root=ET.parse(self.output).getroot();ns={'s':'http://www.w3.org/2000/svg'}
        self.assertEqual(len(root.findall('.//s:circle',ns)),12)
        self.assertEqual(len([e for e in root.findall('.//s:polyline',ns) if '#A5BDB6' in e.get('style','')]),6)
        lines=[e.get('points').split() for e in root.findall('.//s:polyline',ns) if '#A5BDB6' in e.get('style','')]
        # Independent mapping from displayed axis ticks: y(3)=241.67 and y(6)=49.27.
        coordinates=sorted((round(float(a.split(',')[1]),2),round(float(b.split(',')[1]),2)) for a,b in lines)
        pairs=[(3,4.4),(4,4.7),(5,5.3),(4,6),(6,6.5),(4,5.8)]
        expected=sorted((241.67-(a-3)*64.13,241.67-(b-3)*64.13) for a,b in pairs)
        for actual,want in zip(coordinates,expected):
            for val,target in zip(actual,want): self.assertAlmostEqual(val,target,delta=0.04)

if __name__=='__main__': unittest.main()
