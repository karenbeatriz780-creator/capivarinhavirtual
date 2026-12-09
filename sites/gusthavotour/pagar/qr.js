var QRCodeGen = (function(){
  var TOTAL_CW = [26,44,70,100,134,172,196,242,292,346];
  var ECC_PB = [
    [7,10,13,17],[10,16,22,28],[15,26,18,22],[20,18,26,16],[26,24,18,22],
    [18,16,24,28],[20,18,18,26],[24,22,22,26],[30,22,20,24],[18,26,24,28]
  ];
  var NBLK = [
    [1,1,1,1],[1,1,1,1],[1,1,2,2],[1,2,2,4],[1,2,4,4],
    [2,4,4,4],[2,4,6,5],[2,4,6,6],[2,5,8,8],[4,5,8,8]
  ];
  var ALIGN = [[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50]];
  var ECIDX = {L:0,M:1,Q:2,H:3};
  var ECBITS = {L:1,M:0,Q:3,H:2};

  var EXP = new Array(512), LOG = new Array(256);
  (function(){ var x=1,i; for(i=0;i<255;i++){ EXP[i]=x; LOG[x]=i; x<<=1; if(x&0x100) x^=0x11D; }
    for(i=255;i<512;i++) EXP[i]=EXP[i-255]; })();
  function gmul(a,b){ if(a===0||b===0) return 0; return EXP[LOG[a]+LOG[b]]; }

  function genPoly(n){
    var poly=[1], i, j;
    for(i=0;i<n;i++){
      var next = new Array(poly.length+1); for(j=0;j<next.length;j++) next[j]=0;
      for(j=0;j<poly.length;j++){ next[j] ^= poly[j]; next[j+1] ^= gmul(poly[j], EXP[i]); }
      poly = next;
    }
    return poly;
  }
  function rsEncode(data, ecLen){
    var gen = genPoly(ecLen), res = new Array(ecLen), i, j;
    for(i=0;i<ecLen;i++) res[i]=0;
    for(i=0;i<data.length;i++){
      var factor = data[i] ^ res[0];
      res.shift(); res.push(0);
      for(j=0;j<ecLen;j++) res[j] ^= gmul(gen[j+1], factor);
    }
    return res;
  }

  function utf8Bytes(str){
    var out=[], i, c;
    for(i=0;i<str.length;i++){
      c = str.charCodeAt(i);
      if(c<0x80) out.push(c);
      else if(c<0x800){ out.push(0xC0|(c>>6), 0x80|(c&63)); }
      else if(c<0xD800 || c>=0xE000){ out.push(0xE0|(c>>12), 0x80|((c>>6)&63), 0x80|(c&63)); }
      else { i++; var cp = 0x10000 + (((c&0x3FF)<<10) | (str.charCodeAt(i)&0x3FF));
        out.push(0xF0|(cp>>18), 0x80|((cp>>12)&63), 0x80|((cp>>6)&63), 0x80|(cp&63)); }
    }
    return out;
  }

  function dataCapacity(ver, ec){
    var e = ECIDX[ec];
    return TOTAL_CW[ver-1] - ECC_PB[ver-1][e]*NBLK[ver-1][e];
  }

  function build(text, ecLevel){
    var ec = ecLevel || 'M';
    var bytes = utf8Bytes(text);
    var ver = 0, v;
    for(v=1; v<=10; v++){
      var ccBits = (v<10)?8:16;
      var need = 4 + ccBits + bytes.length*8;
      if(dataCapacity(v, ec)*8 >= need){ ver = v; break; }
    }
    if(!ver){
      if(ec!=='L') return build(text,'L');
      throw new Error('Conteudo grande demais para QR');
    }

    // --- bit stream
    var bits = [];
    function put(val, len){ for(var i=len-1;i>=0;i--) bits.push((val>>>i)&1); }
    put(4,4);
    put(bytes.length, ver<10?8:16);
    for(var i=0;i<bytes.length;i++) put(bytes[i],8);
    var capBits = dataCapacity(ver, ec)*8;
    var term = Math.min(4, capBits - bits.length);
    for(i=0;i<term;i++) bits.push(0);
    while(bits.length % 8) bits.push(0);
    var dataCw = [];
    for(i=0;i<bits.length;i+=8){
      var b=0; for(var k=0;k<8;k++) b=(b<<1)|bits[i+k];
      dataCw.push(b);
    }
    var padBytes=[0xEC,0x11], p=0;
    while(dataCw.length < dataCapacity(ver, ec)){ dataCw.push(padBytes[p++%2]); }

    // --- blocks
    var e = ECIDX[ec], nb = NBLK[ver-1][e], ecLen = ECC_PB[ver-1][e];
    var totalData = dataCapacity(ver, ec);
    var shortLen = Math.floor(totalData/nb), numLong = totalData % nb;
    var dblocks=[], eblocks=[], off=0;
    for(i=0;i<nb;i++){
      var len = shortLen + (i >= nb-numLong ? 1 : 0);
      var blk = dataCw.slice(off, off+len); off += len;
      dblocks.push(blk);
      eblocks.push(rsEncode(blk, ecLen));
    }
    var finalCw=[], maxLen = shortLen+ (numLong?1:0);
    for(i=0;i<maxLen;i++) for(var b2=0;b2<nb;b2++) if(i<dblocks[b2].length) finalCw.push(dblocks[b2][i]);
    for(i=0;i<ecLen;i++) for(b2=0;b2<nb;b2++) finalCw.push(eblocks[b2][i]);

    // --- matrix
    var size = ver*4 + 17;
    var m = [], res = [];
    for(i=0;i<size;i++){ m.push(new Array(size).fill(0)); res.push(new Array(size).fill(0)); }
    function setF(r,c,val){ if(r<0||c<0||r>=size||c>=size) return; m[r][c]=val; res[r][c]=1; }

    function finder(r,c){
      for(var dr=-1;dr<=7;dr++) for(var dc=-1;dc<=7;dc++){
        var rr=r+dr, cc=c+dc;
        if(rr<0||cc<0||rr>=size||cc>=size) continue;
        var on = (dr>=0&&dr<=6&&(dc===0||dc===6)) || (dc>=0&&dc<=6&&(dr===0||dr===6)) ||
                 (dr>=2&&dr<=4&&dc>=2&&dc<=4);
        setF(rr,cc,on?1:0);
      }
    }
    finder(0,0); finder(0,size-7); finder(size-7,0);

    var ap = ALIGN[ver-1];
    for(i=0;i<ap.length;i++) for(var j=0;j<ap.length;j++){
      var ar=ap[i], ac=ap[j];
      if((ar<=8&&ac<=8)||(ar<=8&&ac>=size-9)||(ar>=size-9&&ac<=8)) continue;
      for(var dr2=-2;dr2<=2;dr2++) for(var dc2=-2;dc2<=2;dc2++){
        var on2 = Math.max(Math.abs(dr2),Math.abs(dc2))!==1;
        setF(ar+dr2, ac+dc2, on2?1:0);
      }
    }
    for(i=8;i<size-8;i++){ setF(6,i,(i%2===0)?1:0); setF(i,6,(i%2===0)?1:0); }
    setF(size-8,8,1); // dark module

    // reserve format areas
    for(i=0;i<9;i++){ if(!res[8][i]) setF(8,i,0); if(!res[i][8]) setF(i,8,0); }
    for(i=0;i<8;i++){ if(!res[8][size-1-i]) setF(8,size-1-i,0); if(!res[size-1-i][8]) setF(size-1-i,8,0); }

    if(ver>=7){
      var rem2 = ver<<12, ii;
      for(ii=0;ii<6;ii++){ if(rem2 & (1<<(17-ii))) rem2 ^= (0x1F25 << (5-ii)); }
      var vinfo = ((ver<<12) | (rem2 & 0xFFF));
      for(i=0;i<18;i++){
        var vbit = (vinfo>>i)&1;
        setF(Math.floor(i/3), size-11+(i%3), vbit);
        setF(size-11+(i%3), Math.floor(i/3), vbit);
      }
    }

    // --- place data
    var dir=-1, row=size-1, col=size-1, idx=0, bitI=0;
    while(col>0){
      if(col===6) col--;
      while(true){
        for(var q=0;q<2;q++){
          var cc2 = col-q;
          if(!res[row][cc2]){
            var dark = 0;
            if(idx < finalCw.length){ dark = (finalCw[idx] >>> (7-bitI)) & 1; }
            m[row][cc2] = dark;
            bitI++; if(bitI===8){ bitI=0; idx++; }
          }
        }
        row += dir;
        if(row<0||row>=size){ row -= dir; dir = -dir; break; }
      }
      col -= 2;
    }

    // --- masks
    function maskFn(k,r,c){
      switch(k){
        case 0: return (r+c)%2===0;
        case 1: return r%2===0;
        case 2: return c%3===0;
        case 3: return (r+c)%3===0;
        case 4: return (Math.floor(r/2)+Math.floor(c/3))%2===0;
        case 5: return (r*c)%2 + (r*c)%3 === 0;
        case 6: return ((r*c)%2 + (r*c)%3)%2===0;
        case 7: return ((r+c)%2 + (r*c)%3)%2===0;
      }
    }
    function fmtBits(ecl, mask){
      var d2 = (ECBITS[ecl]<<3)|mask, rem3 = d2<<10, i2;
      for(i2=0;i2<5;i2++){ if(rem3 & (1<<(14-i2))) rem3 ^= (0x537 << (4-i2)); }
      return ((d2<<10)|(rem3 & 0x3FF)) ^ 0x5412;
    }
    function applyFormat(mat, ecl, mask){
      var f = fmtBits(ecl, mask), i3;
      for(i3=0;i3<15;i3++){
        var bit = (f>>i3)&1;
        /* posições oficiais (linha, coluna) — antes estavam trocadas e o QR não lia */
        if(i3<6)        mat[i3][8] = bit;
        else if(i3===6) mat[7][8] = bit;
        else if(i3===7) mat[8][8] = bit;
        else if(i3===8) mat[8][7] = bit;
        else            mat[8][14-i3] = bit;
        if(i3<8) mat[8][size-1-i3] = bit;
        else     mat[size-15+i3][8] = bit;
      }
      mat[size-8][8] = 1;
    }
    function penalty(mat){
      var s=0, i4,j4,k4;
      for(i4=0;i4<size;i4++){
        for(var dirn=0;dirn<2;dirn++){
          var run=1, prev=dirn?mat[0][i4]:mat[i4][0];
          for(j4=1;j4<size;j4++){
            var cur = dirn?mat[j4][i4]:mat[i4][j4];
            if(cur===prev) run++;
            else { if(run>=5) s += 3 + (run-5); run=1; prev=cur; }
          }
          if(run>=5) s += 3 + (run-5);
        }
      }
      for(i4=0;i4<size-1;i4++) for(j4=0;j4<size-1;j4++){
        var v0=mat[i4][j4];
        if(v0===mat[i4][j4+1] && v0===mat[i4+1][j4] && v0===mat[i4+1][j4+1]) s+=3;
      }
      var pat=[1,0,1,1,1,0,1,0,0,0,0];
      var pat2=[0,0,0,0,1,0,1,1,1,0,1];
      for(i4=0;i4<size;i4++) for(j4=0;j4<=size-11;j4++){
        var ok1=true, ok2=true;
        for(k4=0;k4<11;k4++){ if(mat[i4][j4+k4]!==pat[k4]) ok1=false; if(mat[i4][j4+k4]!==pat2[k4]) ok2=false; }
        if(ok1) s+=40; if(ok2) s+=40;
        ok1=true; ok2=true;
        for(k4=0;k4<11;k4++){ if(mat[j4+k4][i4]!==pat[k4]) ok1=false; if(mat[j4+k4][i4]!==pat2[k4]) ok2=false; }
        if(ok1) s+=40; if(ok2) s+=40;
      }
      var dark=0;
      for(i4=0;i4<size;i4++) for(j4=0;j4<size;j4++) if(mat[i4][j4]) dark++;
      var pct = dark*100/(size*size);
      s += Math.floor(Math.abs(pct-50)/5)*10;
      return s;
    }

    var best=null, bestScore=Infinity, bestMask=0;
    for(var mk=0; mk<8; mk++){
      var cand=[];
      for(i=0;i<size;i++) cand.push(m[i].slice());
      for(i=0;i<size;i++) for(j=0;j<size;j++){
        if(!res[i][j] && maskFn(mk,i,j)) cand[i][j] ^= 1;
      }
      applyFormat(cand, ec, mk);
      var sc = penalty(cand);
      if(sc<bestScore){ bestScore=sc; best=cand; bestMask=mk; }
    }
    return {matrix:best, size:size, version:ver, ec:ec, mask:bestMask};
  }

  function toSVG(text, opts){
    opts = opts || {};
    var q = build(text, opts.ec||'M');
    var quiet = opts.quiet===undefined?2:opts.quiet;
    var n = q.size + quiet*2;
    var dark = opts.dark||'#161113', light = opts.light||'#ffffff';
    var path = '';
    for(var r=0;r<q.size;r++){
      var c=0;
      while(c<q.size){
        if(q.matrix[r][c]){
          var st=c; while(c<q.size && q.matrix[r][c]) c++;
          path += 'M'+(st+quiet)+' '+(r+quiet)+'h'+(c-st)+'v1h'+(-(c-st))+'z';
        } else c++;
      }
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+n+' '+n+'" shape-rendering="crispEdges">'+
      '<rect width="'+n+'" height="'+n+'" fill="'+light+'"/><path d="'+path+'" fill="'+dark+'"/></svg>';
  }
  return {build:build, toSVG:toSVG};
})();
window.QRCodeGen=QRCodeGen;
