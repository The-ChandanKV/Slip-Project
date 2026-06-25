import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import SignatureCanvas from 'react-signature-canvas';
import { slipsApi } from '../api/slips';
import { usersApi } from '../api/users';
import { useAuth } from '../hooks/useAuth';
import { Button } from '../components/ui/Button';
import { FormField } from '../components/ui/FormField';

const slipSchema = z.object({
  region: z.string().min(1, 'Region is required'),
  arboristDistrict: z.string().min(1, 'Arborist District is required'),
  arboristId: z.string().optional(),
  workType: z.string().min(1, 'Work Type is required'),
  budgetCode: z.string().min(1, 'Budget Code is required'),
  circuitId: z.string().min(1, 'Circuit ID is required'),
  vendorCompanyId: z.string().min(1, 'Vendor Company is required'),
  crewForeman: z.string().min(1, 'Crew Foreman is required'),
  crewForemanPhone: z.string().min(10, 'Valid phone required'),
  detailDate: z.string().min(1, 'Detail Date is required'),
  detailType: z.string().min(1, 'Detail Type is required'),
  timeFrom: z.string().min(1, 'Start time is required'),
  timeTo: z.string().min(1, 'End time is required'),
  hoursWorked: z.number().min(0, 'Must be positive'),
  officerName: z.string().min(1, 'Officer Name is required'),
  officerEmail: z.string().email('Valid email required'),
  officerPhone: z.string().min(10, 'Valid phone required'),
  officerRank: z.string().min(1, 'Rank is required'),
  cruiserNumber: z.string().min(1, 'Cruiser # is required'),
  billingDepartment: z.string().min(1, 'Billing Department is required'),
  hoursToBeBilled: z.number().min(0, 'Must be positive'),
});

type SlipFormData = z.infer<typeof slipSchema>;

export const SlipFormPage: React.FC = () => {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const signatureRef = useRef<SignatureCanvas>(null);
  const [signatureUrl, setSignatureUrl] = useState<string | null>(null);

  const { data: slip, isLoading: isLoadingSlip } = useQuery({
    queryKey: ['slip', id],
    queryFn: () => slipsApi.getSlip(id!),
    enabled: isEdit,
  });

  const { data: arboristsRes } = useQuery({
    queryKey: ['users', 'arborists'],
    queryFn: () => usersApi.getUsers({ role: 'NG Arborist', perPage: 100 }),
  });

  const { control, handleSubmit, reset, watch, setValue, formState: { errors } } = useForm<SlipFormData>({
    resolver: zodResolver(slipSchema),
    defaultValues: {
      vendorCompanyId: user?.organisation?.id || '',
      detailType: 'Hourly',
    },
  });

  useEffect(() => {
    if (slip) {
      reset({
        region: slip.region,
        arboristDistrict: slip.arboristDistrict,
        arboristId: slip.arboristId || '',
        workType: slip.workType,
        budgetCode: slip.budgetCode,
        circuitId: slip.circuitId,
        vendorCompanyId: slip.vendorCompanyId,
        crewForeman: slip.crewForeman,
        crewForemanPhone: slip.crewForemanPhone,
        detailDate: slip.detailDate.split('T')[0],
        detailType: slip.detailType,
        timeFrom: slip.timeFrom,
        timeTo: slip.timeTo,
        hoursWorked: Number(slip.hoursWorked),
        officerName: slip.officerName,
        officerEmail: slip.officerEmail,
        officerPhone: slip.officerPhone,
        officerRank: slip.officerRank,
        cruiserNumber: slip.cruiserNumber,
        billingDepartment: slip.billingDepartment,
        hoursToBeBilled: Number(slip.hoursToBeBilled),
      });
      setSignatureUrl(slip.officerSignatureUrl);
    }
  }, [slip, reset]);

  const calculateHours = (from: string, to: string) => {
    if (!from || !to) return;
    const [h1, m1] = from.split(':').map(Number);
    const [h2, m2] = to.split(':').map(Number);
    let diff = (h2 * 60 + m2) - (h1 * 60 + m1);
    if (diff < 0) diff += 24 * 60;
    setValue('hoursWorked', Number((diff / 60).toFixed(2)));
  };

  const timeFrom = watch('timeFrom');
  const timeTo = watch('timeTo');

  const saveMutation = useMutation({
    mutationFn: async ({ data, targetStatus }: { data: any, targetStatus?: string }) => {
      let finalSignatureUrl = signatureUrl;
      if (signatureRef.current && !signatureRef.current.isEmpty()) {
        const base64 = signatureRef.current.getTrimmedCanvas().toDataURL('image/png');
        finalSignatureUrl = await slipsApi.uploadSignature(base64);
      }
      
      const payload = { ...data, officerSignatureUrl: finalSignatureUrl };
      let savedSlip;

      if (isEdit) {
        savedSlip = await slipsApi.updateSlip(id!, payload);
      } else {
        savedSlip = await slipsApi.createSlip(payload);
      }

      if (targetStatus && targetStatus !== savedSlip.status) {
        await slipsApi.transitionSlip(savedSlip.id, targetStatus);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['slips'] });
      toast.success(isEdit ? 'Slip updated successfully' : 'Slip created successfully');
      navigate('/slips');
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to save slip');
    }
  });

  const onSubmit = (data: SlipFormData, targetStatus?: string) => {
    if (targetStatus === 'Billable') {
      if (!signatureUrl && (!signatureRef.current || signatureRef.current.isEmpty())) {
        toast.error('Officer signature is required to submit as Billable');
        return;
      }
    }
    saveMutation.mutate({ data, targetStatus });
  };

  if (isLoadingSlip) return <div className="p-6">Loading...</div>;

  const isConfirmed = slip?.status === 'Confirmed';

  return (
    <div className="max-w-4xl mx-auto pb-24">
      <h1 className="text-2xl font-bold mb-6">{isEdit ? 'Edit Police Slip' : 'New Police Slip'}</h1>
      
      <form className="space-y-6">
        {/* Section 1 */}
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
          <h2 className="text-lg font-semibold mb-4 border-b pb-2">1. Location & Metadata</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Controller name="region" control={control} render={({ field }) => (
              <FormField label="Region" required error={errors.region?.message}>
                <input {...field} disabled={isConfirmed} className="w-full border rounded p-2" />
              </FormField>
            )} />
            <Controller name="arboristDistrict" control={control} render={({ field }) => (
              <FormField label="Arborist District" required error={errors.arboristDistrict?.message}>
                <input {...field} disabled={isConfirmed} className="w-full border rounded p-2" />
              </FormField>
            )} />
            <Controller name="arboristId" control={control} render={({ field }) => (
              <FormField label="Arborist" required error={errors.arboristId?.message}>
                <select {...field} disabled={isConfirmed} className="w-full border rounded p-2">
                  <option value="">Select Arborist</option>
                  {arboristsRes?.data?.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
              </FormField>
            )} />
            <Controller name="workType" control={control} render={({ field }) => (
              <FormField label="Work Type" required error={errors.workType?.message}>
                <select {...field} disabled={isConfirmed} className="w-full border rounded p-2">
                  <option value="">Select Type</option>
                  <option value="HTMP">HTMP</option>
                  <option value="Trimming">Trimming</option>
                  <option value="Clearance">Clearance</option>
                  <option value="Patrol">Patrol</option>
                </select>
              </FormField>
            )} />
            <Controller name="budgetCode" control={control} render={({ field }) => (
              <FormField label="Budget Code" required error={errors.budgetCode?.message}>
                <input {...field} disabled={isConfirmed} className="w-full border rounded p-2" />
              </FormField>
            )} />
            <Controller name="circuitId" control={control} render={({ field }) => (
              <FormField label="Circuit ID" required error={errors.circuitId?.message}>
                <input {...field} disabled={isConfirmed} className="w-full border rounded p-2" />
              </FormField>
            )} />
          </div>
        </div>

        {/* Section 2 */}
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
          <h2 className="text-lg font-semibold mb-4 border-b pb-2">2. Vendor Details</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Controller name="crewForeman" control={control} render={({ field }) => (
              <FormField label="Crew Foreman" required error={errors.crewForeman?.message}>
                <input {...field} disabled={isConfirmed} className="w-full border rounded p-2" />
              </FormField>
            )} />
            <Controller name="crewForemanPhone" control={control} render={({ field }) => (
              <FormField label="Foreman Phone" required error={errors.crewForemanPhone?.message}>
                <input {...field} disabled={isConfirmed} className="w-full border rounded p-2" />
              </FormField>
            )} />
          </div>
        </div>

        {/* Section 3 */}
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
          <h2 className="text-lg font-semibold mb-4 border-b pb-2">3. Time Tracking</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Controller name="detailDate" control={control} render={({ field }) => (
              <FormField label="Detail Date" required error={errors.detailDate?.message}>
                <input type="date" {...field} disabled={isConfirmed} className="w-full border rounded p-2" />
              </FormField>
            )} />
            <Controller name="detailType" control={control} render={({ field }) => (
              <FormField label="Detail Type" required error={errors.detailType?.message}>
                <select {...field} disabled={isConfirmed} className="w-full border rounded p-2">
                  <option value="Hourly">Hourly</option>
                </select>
              </FormField>
            )} />
            <Controller name="timeFrom" control={control} render={({ field }) => (
              <FormField label="Time From" required error={errors.timeFrom?.message}>
                <input type="time" {...field} onBlur={(e) => { field.onBlur(); calculateHours(e.target.value, timeTo); }} disabled={isConfirmed} className="w-full border rounded p-2" />
              </FormField>
            )} />
            <Controller name="timeTo" control={control} render={({ field }) => (
              <FormField label="Time To" required error={errors.timeTo?.message}>
                <input type="time" {...field} onBlur={(e) => { field.onBlur(); calculateHours(timeFrom, e.target.value); }} disabled={isConfirmed} className="w-full border rounded p-2" />
              </FormField>
            )} />
            <Controller name="hoursWorked" control={control} render={({ field }) => (
              <FormField label="Hours Worked" required error={errors.hoursWorked?.message}>
                <input type="number" step="0.1" {...field} onChange={e => field.onChange(parseFloat(e.target.value))} disabled={isConfirmed} className="w-full border rounded p-2" />
              </FormField>
            )} />
          </div>
        </div>

        {/* Section 4 */}
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
          <h2 className="text-lg font-semibold mb-4 border-b pb-2">4. Officer Details</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Controller name="officerName" control={control} render={({ field }) => (
              <FormField label="Officer Name" required error={errors.officerName?.message}>
                <input {...field} disabled={isConfirmed} className="w-full border rounded p-2" />
              </FormField>
            )} />
            <Controller name="officerEmail" control={control} render={({ field }) => (
              <FormField label="Officer Email" required error={errors.officerEmail?.message}>
                <input type="email" {...field} disabled={isConfirmed} className="w-full border rounded p-2" />
              </FormField>
            )} />
            <Controller name="officerPhone" control={control} render={({ field }) => (
              <FormField label="Officer Phone" required error={errors.officerPhone?.message}>
                <input {...field} disabled={isConfirmed} className="w-full border rounded p-2" />
              </FormField>
            )} />
            <Controller name="officerRank" control={control} render={({ field }) => (
              <FormField label="Officer Rank" required error={errors.officerRank?.message}>
                <select {...field} disabled={isConfirmed} className="w-full border rounded p-2">
                  <option value="">Select Rank</option>
                  <option value="Officer">Officer</option>
                  <option value="Sergeant">Sergeant</option>
                  <option value="Lieutenant">Lieutenant</option>
                  <option value="Captain">Captain</option>
                  <option value="Detective">Detective</option>
                </select>
              </FormField>
            )} />
            <Controller name="cruiserNumber" control={control} render={({ field }) => (
              <FormField label="Cruiser #" required error={errors.cruiserNumber?.message}>
                <input {...field} disabled={isConfirmed} className="w-full border rounded p-2" />
              </FormField>
            )} />
            <Controller name="billingDepartment" control={control} render={({ field }) => (
              <FormField label="Billing Department" required error={errors.billingDepartment?.message}>
                <input {...field} disabled={isConfirmed} className="w-full border rounded p-2" />
              </FormField>
            )} />
            <Controller name="hoursToBeBilled" control={control} render={({ field }) => (
              <FormField label="Hours to be Billed" required error={errors.hoursToBeBilled?.message}>
                <input type="number" step="0.1" {...field} onChange={e => field.onChange(parseFloat(e.target.value))} disabled={isConfirmed} className="w-full border rounded p-2" />
              </FormField>
            )} />
          </div>
        </div>

        {/* Section 5 */}
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
          <h2 className="text-lg font-semibold mb-4 border-b pb-2">5. Verification</h2>
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">Officer Signature <span className="text-red-500">*</span></label>
            {signatureUrl && !isConfirmed ? (
              <div className="space-y-2">
                <img src={signatureUrl} alt="Signature" className="border rounded bg-gray-50 h-32 object-contain" />
                <Button variant="ghost" size="sm" onClick={() => setSignatureUrl(null)}>Re-sign</Button>
              </div>
            ) : signatureUrl && isConfirmed ? (
              <img src={signatureUrl} alt="Signature" className="border rounded bg-gray-50 h-32 object-contain" />
            ) : (
              <div className="border rounded bg-gray-50">
                <SignatureCanvas 
                  ref={signatureRef} 
                  canvasProps={{ className: 'w-full h-32' }}
                  backgroundColor="rgb(249, 250, 251)"
                />
                <div className="flex justify-end p-2 border-t">
                  <Button variant="ghost" size="sm" onClick={() => signatureRef.current?.clear()} type="button">Clear</Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </form>

      {/* Sticky Footer */}
      {!isConfirmed && (
        <div className="fixed bottom-0 left-0 right-0 bg-white border-t p-4 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.1)] z-10 md:left-64">
          <div className="max-w-4xl mx-auto flex flex-wrap gap-4 justify-end">
            <Button variant="ghost" onClick={() => navigate(-1)} disabled={saveMutation.isPending}>Cancel</Button>
            <Button variant="danger" onClick={handleSubmit((d) => onSubmit(d, 'NonBillable'))} disabled={saveMutation.isPending}>Mark as Non-Billable</Button>
            <Button variant="secondary" onClick={handleSubmit((d) => onSubmit(d, 'Draft'))} disabled={saveMutation.isPending}>Save as Draft</Button>
            <Button variant="primary" onClick={handleSubmit((d) => onSubmit(d, 'Billable'))} loading={saveMutation.isPending}>Submit as Billable</Button>
          </div>
        </div>
      )}
    </div>
  );
};
