// 시계 조절(LD_PRELOAD): SIM_CLOCK 파일의 초를 실제 시각에 더해 돌려준다. PostgreSQL now()를 가짜 날짜(12/31 → 1/1)로 움직이려고 쓴다.
#define _GNU_SOURCE
#include <dlfcn.h>
#include <time.h>
#include <sys/time.h>
#include <sys/mman.h>
#include <fcntl.h>
#include <stdlib.h>
#include <unistd.h>
static volatile long long *off; static int tried;
static long long o(void){ if(!off && !tried){ tried=1; const char*p=getenv("SIM_CLOCK"); int f=p?open(p,O_RDONLY):-1; if(f>=0){ void*m=mmap(0,8,PROT_READ,MAP_SHARED,f,0); if(m!=MAP_FAILED) off=m; close(f);} } return off?*off:0; }
int clock_gettime(clockid_t c, struct timespec*t){ static int(*r)(clockid_t,struct timespec*); if(!r) r=dlsym(RTLD_NEXT,"clock_gettime"); int x=r(c,t); if(!x && (c==CLOCK_REALTIME||c==CLOCK_REALTIME_COARSE)) t->tv_sec+=o(); return x; }
int gettimeofday(struct timeval*t, void*z){ struct timespec s; if(clock_gettime(CLOCK_REALTIME,&s)) return -1; if(t){ t->tv_sec=s.tv_sec; t->tv_usec=s.tv_nsec/1000; } return 0; }
time_t time(time_t*t){ struct timespec s; clock_gettime(CLOCK_REALTIME,&s); if(t)*t=s.tv_sec; return s.tv_sec; }
