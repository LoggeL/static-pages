/* Duenner Aufsatz auf den Cholesky-Loeser aus Apples Accelerate (macOS). Bauen: clang -O2 -shared -framework Accelerate -o cholesky.dylib cholesky.c */
#include <Accelerate/Accelerate.h>
#include <stdlib.h>
typedef struct { SparseOpaqueFactorization_Double f; } Faktor;
void *faktor(int n, long *sp, int *zi, double *w) {
  SparseAttributes_t a = {0}; a.kind = SparseSymmetric; a.triangle = SparseLowerTriangle;
  SparseMatrix_Double A = {.structure = {.rowCount=n,.columnCount=n,.columnStarts=sp,.rowIndices=zi,.attributes=a,.blockSize=1}, .data=w};
  Faktor *F = malloc(sizeof(Faktor)); F->f = SparseFactor(SparseFactorizationCholesky, A);
  if (F->f.status != SparseStatusOK) { free(F); return NULL; } return F; }
void loese(void *F, int n, int m, double *b) { DenseMatrix_Double B = {.rowCount=n,.columnCount=m,.columnStride=n,.data=b}; SparseSolve(((Faktor*)F)->f, B); }
void frei(void *F) { SparseCleanup(((Faktor*)F)->f); free(F); }
