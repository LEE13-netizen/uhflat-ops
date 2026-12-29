// 로컬 PostgreSQL 시계만 옮기는 작은 끼움(LD_PRELOAD). /tmp/pg613clk 파일의 8바이트 정수(초)를 지금 시각에 더한다
#define _GNU_SOURCE
#include <dlfcn.h>
#include <fcntl.h>
#include <sys/mman.h>
#include <sys/time.h>
#include <time.h>
#include <unistd.h>
#include <stdlib.h>
static volatile long long *off;
static long long o(void){ if(!off){ int f=open(getenv("PG613CLK")?getenv("PG613CLK"):"/tmp/pg613clk",O_RDONLY); if(f<0) return 0; void*p=mmap(0,8,PROT_READ,MAP_SHARED,f,0); close(f); if(p==MAP_FAILED) return 0; off=p;} return *off; }
int clock_gettime(clockid_t c, struct timespec*t){ static int(*r)(clockid_t,struct timespec*); if(!r) r=dlsym(RTLD_NEXT,"clock_gettime"); int x=r(c,t); if(c==CLOCK_REALTIME) t->tv_sec+=o(); return x; }
int gettimeofday(struct timeval*t, void*z){ static int(*r)(struct timeval*,void*); if(!r) r=dlsym(RTLD_NEXT,"gettimeofday"); int x=r(t,z); t->tv_sec+=o(); return x; }
time_t time(time_t*t){ static time_t(*r)(time_t*); if(!r) r=dlsym(RTLD_NEXT,"time"); time_t x=r(0)+o(); if(t)*t=x; return x; }
