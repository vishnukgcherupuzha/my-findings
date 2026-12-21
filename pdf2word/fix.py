import sys, docx
from docx.shared import Emu
from docx.oxml.ns import qn
d=docx.Document(sys.argv[1])
for s in d.sections:
    s.bottom_margin=Emu(0); s.footer_distance=Emu(0); s.header_distance=Emu(0)
    if s.top_margin>Emu(200000): s.top_margin=Emu(96520)
body=d.element.body
# remove empty paragraphs immediately before a section break paragraph or at section end
kids=list(body.iterchildren())
for el in kids:
    if el.tag==qn('w:p'):
        txt=''.join(el.itertext()).strip()
        has_sect=el.find('.//'+qn('w:sectPr')) is not None
        has_draw=el.find('.//'+qn('w:drawing')) is not None
        if not txt and not has_sect and not has_draw:
            nxt=el.getnext()
            if nxt is not None and nxt.tag==qn('w:p') and nxt.find('.//'+qn('w:sectPr')) is not None and not ''.join(nxt.itertext()).strip():
                body.remove(el)
# shrink section-break paragraphs to 1pt
for p in body.iter(qn('w:p')):
    if p.find('.//'+qn('w:sectPr')) is not None and not ''.join(p.itertext()).strip():
        ppr=p.find(qn('w:pPr')); sp=ppr.find(qn('w:spacing'))
        if sp is None: sp=ppr.makeelement(qn('w:spacing'),{}); ppr.append(sp)
        sp.set(qn('w:line'),'20'); sp.set(qn('w:lineRule'),'exact'); sp.set(qn('w:before'),'0'); sp.set(qn('w:after'),'0')
d.save(sys.argv[2])
import re
d=docx.Document(sys.argv[2]); body=d.element.body
for p in list(body.iter(qn('w:p'))):
    t=''.join(p.itertext()).strip()
    if re.fullmatch(r'(\d{1,2}\s*)+',t) and p.find('.//'+qn('w:drawing')) is None and p.find('.//'+qn('w:pict')) is None:
        p.getparent().remove(p)
# real page-number footer
from docx.oxml import OxmlElement
from docx.enum.text import WD_ALIGN_PARAGRAPH
for i,s in enumerate(d.sections):
    s.footer_distance=Emu(250000)
    s.footer.is_linked_to_previous = i>0
    if i==0:
        fp=s.footer.paragraphs[0]; fp.alignment=WD_ALIGN_PARAGRAPH.CENTER
        r=fp.add_run()
        for typ,txt in (('begin',None),(None,'PAGE'),('end',None)):
            if typ: e=OxmlElement('w:fldChar'); e.set(qn('w:fldCharType'),typ)
            else: e=OxmlElement('w:instrText'); e.text=txt
            r._r.append(e)
d.save(sys.argv[2])
d=docx.Document(sys.argv[2])
for h in d.element.body.iter(qn('w:trHeight')):
    if h.get(qn('w:hRule'))=='exact' and int(h.get(qn('w:val')))>15200:
        h.set(qn('w:val'),'15200')
d.save(sys.argv[2])
d=docx.Document(sys.argv[2])
for tbl in d.element.body.iter(qn('w:tbl')):
    grid=tbl.find(qn('w:tblGrid')); rows=tbl.findall(qn('w:tr'))
    if grid is None or not rows: continue
    cols=grid.findall(qn('w:gridCol'))
    r=next((r for r in rows if len(r.findall(qn('w:tc')))==len(cols) and not r.findall('.//'+qn('w:gridSpan'))),None)
    if r is None: continue
    try: ws=[int(tc.find(qn('w:tcPr')).find(qn('w:tcW')).get(qn('w:w'))) for tc in r.findall(qn('w:tc'))]
    except Exception: continue
    cols=grid.findall(qn('w:gridCol'))
    if len(cols)==len(ws):
        for c,w in zip(cols,ws): c.set(qn('w:w'),str(w))
d.save(sys.argv[2])
# tall thin inline decorations (sidebars) -> floating behind text so they don't push content
from lxml import etree
WP='http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing'
d=docx.Document(sys.argv[2])
for inl in list(d.element.body.iter('{%s}inline'%WP)):
    ext=inl.find('{%s}extent'%WP); cx,cy=int(ext.get('cx')),int(ext.get('cy'))
    if cy>4_000_000 and cy>8*cx:
        a=etree.SubElement(inl.getparent(),'{%s}anchor'%WP,
          {'distT':'0','distB':'0','distL':'0','distR':'0','simplePos':'0','relativeHeight':'1',
           'behindDoc':'1','locked':'0','layoutInCell':'1','allowOverlap':'1'})
        etree.SubElement(a,'{%s}simplePos'%WP,{'x':'0','y':'0'})
        for tag,rel,off in (('positionH','column','0'),('positionV','paragraph','0')):
            p=etree.SubElement(a,'{%s}%s'%(WP,tag),{'relativeFrom':rel}); o=etree.SubElement(p,'{%s}posOffset'%WP); o.text=off
        a.append(ext); etree.SubElement(a,'{%s}effectExtent'%WP,{'l':'0','t':'0','r':'0','b':'0'})
        etree.SubElement(a,'{%s}wrapNone'%WP)
        for ch in list(inl):
            if ch.tag.split('}')[1] in ('docPr','cNvGraphicFramePr','graphic'): a.append(ch)
        inl.getparent().remove(inl)
d.save(sys.argv[2])
